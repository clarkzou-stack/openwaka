#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const baseline = "20261203094909_baseline";
const usage = "Usage: node scripts/check-migrations.mjs [--dir <drizzle-directory>] | --help";
const remediation = "Use expand/contract: add a compatible column or table, deploy code that supports both versions, then retire the old shape in a later release with -- allow-destructive: <reason>.";

// Tokenize PostgreSQL quoting before interpreting semicolons, keywords or directives.
// Quoted identifiers remain operands. Dollar-quoted function bodies remain literals.
function* tokens(sql) {
  const lex = /--[^\r\n]*|\/\*|\$(?:[\p{L}_][\p{L}\p{N}_]*)?\$|[eE]'(?:\\[\s\S]|''|[^'\\])*'|'(?:''|[^'])*'|"(?:""|[^"])*"|[\p{L}_][\p{L}\p{N}_$]*|\s+|[\s\S]/guy;
  let match;
  while ((match = lex.exec(sql))) {
    const start = match.index;
    const token = match[0];
    let kind = "sql";
    let value = token.toUpperCase();
    if (token === "/*") {
      const delimiters = /\/\*|\*\//g;
      delimiters.lastIndex = lex.lastIndex;
      let depth = 1;
      while (depth) {
        const delimiter = delimiters.exec(sql);
        if (!delimiter) throw new Error("Unterminated block comment");
        depth += delimiter[0] === "/*" ? 1 : -1;
      }
      lex.lastIndex = delimiters.lastIndex;
      kind = "comment";
    } else if (token.startsWith("--")) {
      kind = "line-comment";
    } else if (token.startsWith("$") && token.length > 1) {
      const close = sql.indexOf(token, lex.lastIndex);
      if (close < 0) throw new Error("Unterminated dollar-quoted string");
      lex.lastIndex = close + token.length;
      value = "?";
    } else if (/^(?:E?'|")/i.test(token)) {
      if (token === "'" || token === '"') throw new Error("Unterminated quoted value");
      value = token.startsWith('"') ? "IDENT" : "?";
    } else if (/^\s/.test(token)) {
      kind = "space";
    }
    yield { start, end: lex.lastIndex, kind, value };
  }
}

function rollbackRisk(statement) {
  if (/^DROP TABLE\b/.test(statement)) return "The previous deployment still needs the dropped table.";
  if (/^TRUNCATE\b/.test(statement)) return "Rolling back the app cannot restore the erased rows.";
  if (!statement.startsWith("ALTER ")) return;
  if (/\bRENAME TO\b/.test(statement)) return "The previous deployment still uses the old name.";
  if (/\bRENAME COLUMN \S+ TO\b/.test(statement)) return "The previous deployment still uses the old column name.";
  const table = /^ALTER (?:FOREIGN )?TABLE (?:IF EXISTS )?(?:ONLY )?\S+(?: \. \S+)*(?: \*)? (.*)$/.exec(statement);
  if (!table) return;
  for (const action of table[1].split(" , ")) {
    if (/^DROP (?!CONSTRAINT\b)/.test(action)) return "The previous deployment still needs the dropped column.";
    if (/^RENAME \S+ TO\b/.test(action)) return "The previous deployment still uses the old column name.";
    if (/^ALTER (?:COLUMN )?\S+ (?:SET DATA )?TYPE\b/.test(action)) return "The new column type can break reads or writes from the previous deployment.";
  }
}

function checkFile(file) {
  const sql = readFileSync(file, "utf8");
  let line = 1;
  let startLine;
  let start;
  let words = [];
  let depth = 0;
  let header = true;
  let headerAllowed = false;
  let directiveLine;
  let violations = 0;

  function finish(end) {
    if (words.length && !headerAllowed && directiveLine !== startLine - 1) {
      const why = rollbackRisk(words.join(" "));
      if (why) {
        console.error(file + ":" + startLine + ": " + sql.slice(start, end).trim() + "\n" + why + "\n" + remediation);
        violations++;
      }
    }
    words = [];
    depth = 0;
    directiveLine = undefined;
  }

  for (const token of tokens(sql)) {
    const raw = sql.slice(token.start, token.end);
    if (token.kind === "line-comment" && !words.length && /^--\s*allow-destructive:[ \t]*\S/.test(raw)) {
      const lineStart = sql.lastIndexOf("\n", token.start - 1) + 1;
      if (!sql.slice(lineStart, token.start).trim()) {
        directiveLine = line;
        if (header) headerAllowed = true;
      }
    } else if (token.kind === "sql") {
      header = false;
      if (token.value === ";") {
        finish(token.end);
      } else {
        if (!words.length) {
          start = token.start;
          startLine = line;
        }
        // Ignore nested expressions when matching comma-separated ALTER TABLE actions.
        if (token.value === "(") depth++;
        if (!depth) words.push(token.value);
        else if (token.value === "(" && depth === 1) words.push("(…)");
        if (token.value === ")") depth--;
      }
    }
    line += raw.split("\n").length - 1;
  }
  finish(sql.length);
  return violations;
}

const args = process.argv.slice(2);
if (args.length === 1 && args[0] === "--help") {
  console.log(usage);
  console.log("A standalone -- allow-destructive: <reason> before any SQL covers the file. Later directives cover only the statement on the next line.");
} else if (args.length && !(args.length === 2 && args[0] === "--dir" && args[1].trim() && !args[1].startsWith("-"))) {
  console.error(usage);
  process.exitCode = 2;
} else {
  try {
    const dir = args[1] ?? "packages/db/drizzle";
    const migrations = readdirSync(dir, { withFileTypes: true })
      .filter(entry => entry.isDirectory() && entry.name !== baseline)
      .map(entry => join(dir, entry.name, "migration.sql"))
      .filter(existsSync);
    let violations = 0;
    for (const file of migrations) {
      try {
        violations += checkFile(file);
      } catch (error) {
        throw new Error(file + ": " + error.message);
      }
    }
    console.log("Checked " + migrations.length + " migrations after baseline, " + violations + " destructive statements without a reason.");
    if (violations) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
