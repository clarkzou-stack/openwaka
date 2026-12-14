import assert from "node:assert/strict";
import { globSync } from "node:fs";
import { relative, resolve } from "node:path";
import { it } from "node:test";
import { API, SymbolFlags, type Checker, type Symbol as TsSymbol } from "typescript/unstable/sync";
import * as ts from "typescript/unstable/ast";

const web = resolve(import.meta.dirname, "../..");
const authFile = resolve(web, "lib/api/platform-auth.ts");
const contractFile = resolve(web, "lib/contracts/platform.ts");
const methods = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);

function declaration(checker: Checker, symbol?: TsSymbol) {
  if (symbol && symbol.flags & SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
  return symbol?.valueDeclaration?.resolve();
}

function visit(node: ts.Node, inspect: (node: ts.Node) => void) {
  inspect(node);
  node.forEachChild((child) => { visit(child, inspect); });
}

// Follow the value actually returned, including a response stored for audit logging.
// Stop at nested callbacks: their returns belong to the callback, not the HTTP method.
function guardedResult(checker: Checker, node: ts.Node, wrapper: ts.Node, seen = new Set<ts.Node>()): boolean {
  if (seen.has(node)) return false;
  const next = (child?: ts.Node): boolean => !!child && guardedResult(checker, child, wrapper, new Set(seen).add(node));
  if (ts.isAwaitExpression(node) || ts.isParenthesizedExpression(node)) return next(node.expression);
  if (ts.isVariableDeclaration(node)) {
    return ts.isVariableDeclarationList(node.parent) && !!(node.parent.flags & ts.NodeFlags.Const) && next(node.initializer);
  }
  if (ts.isIdentifier(node)) return next(declaration(checker, checker.getSymbolAtLocation(node)));
  if (ts.isCallExpression(node)) {
    const fn = declaration(checker, checker.getSymbolAtLocation(node.expression));
    if (fn === wrapper) return true;
    return !!fn && fn.getSourceFile().fileName.startsWith(web + "/lib/api/platform-") && next(fn);
  }
  if (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node)) return next(node.body);
  if (!ts.isBlock(node)) return false;
  const returns: ts.ReturnStatement[] = [];
  function collect(child: ts.Node) {
    if (ts.isReturnStatement(child)) returns.push(child);
    else if (!ts.isFunctionLikeDeclaration(child)) child.forEachChild(collect);
  }
  node.forEachChild(collect);
  return returns.length > 0 && returns.every((statement) => next(statement.expression));
}

it("routes every platform method through platformRequest and shared platform contracts", () => {
  const routes = globSync("app/api/platform/**/route.ts", { cwd: web });
  assert.ok(routes.length, "Expected route.ts files under app/api/platform");
  const api = new API();
  try {
    const config = resolve(web, "tsconfig.json");
    const project = api.updateSnapshot({ openProjects: [config] }).getProject(config)!;
    const { checker, program } = project;
    function moduleExport(source: ts.SourceFile, name: string) {
      const moduleSymbol = checker.getSymbolAtLocation(source)!;
      return declaration(checker, checker.getMemberInModuleExports(moduleSymbol, name));
    }
    const auth = program.getSourceFile(authFile)!;
    const wrapper = moduleExport(auth, "platformRequest");
    assert.ok(wrapper, "lib/api/platform-auth.ts must export platformRequest");

    const versioning = program.getSourceFile(resolve(web, "lib/api/versioning.ts"))!;
    const resolver = moduleExport(versioning, "resolveApiVersion");
    const header = moduleExport(versioning, "WAKA_VERSION_HEADER");
    let resolves = false;
    visit(wrapper, (node) => {
      if (ts.isCallExpression(node) && declaration(checker, checker.getSymbolAtLocation(node.expression)) === resolver) resolves = true;
    });
    let setsHeader = false;
    visit(auth, (node) => {
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "set"
        && node.arguments[0] && declaration(checker, checker.getSymbolAtLocation(node.arguments[0])) === header) setsHeader = true;
    });
    assert.ok(resolver && resolves, "lib/api/platform-auth.ts: call resolveApiVersion inside platformRequest after authentication");
    assert.ok(header && setsHeader, "lib/api/platform-auth.ts: attach WAKA_VERSION_HEADER to the authenticated response headers");

    for (const file of routes) {
      const source = program.getSourceFile(resolve(web, file))!;
      const exports = checker.getExportsOfModule(checker.getSymbolAtLocation(source)!).filter((symbol) => methods.has(symbol.name));
      assert.ok(exports.length, file + ": export an HTTP method wrapped in platformRequest");
      for (const method of exports) {
        const handler = declaration(checker, method);
        const label = file + " (" + method.name + ")";
        assert.ok(handler, label + ": export a handler that returns platformRequest(...)");

        const owners = new Set<ts.SourceFile>();
        if (handler.getSourceFile() === source) {
          visit(handler, (node) => {
            if (!ts.isIdentifier(node)) return;
            const target = declaration(checker, checker.getSymbolAtLocation(node))?.getSourceFile();
            if (target && target.fileName.startsWith(web + "/lib/api/") && target.fileName !== authFile) owners.add(target);
          });
        }
        if (!owners.size) owners.add(handler.getSourceFile());
        const files = Array.from(owners, (owner) => relative(web, owner.fileName)).join(", ");
        assert.ok(guardedResult(checker, handler, wrapper),
          label + ": return platformRequest(...) on every path in the route or its implementation in " + files);
        for (const owner of owners) {
          const importsContract = owner.statements.some((node) => ts.isImportDeclaration(node) && node.importClause
            && declaration(checker, checker.getSymbolAtLocation(node.moduleSpecifier))?.getSourceFile().fileName === contractFile);
          assert.ok(importsContract, relative(web, owner.fileName) + ": import the endpoint schema or response type from lib/contracts/platform for " + label);
        }
      }
    }
  } finally {
    api.close();
  }
});
