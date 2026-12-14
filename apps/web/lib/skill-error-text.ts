import type { Locale } from "./locale";

// The shared validator also serves agent tools. Translate its existing diagnostic contract only at the UI boundary.
const REASONS: Array<[RegExp, string, string]> = [
  [/^SKILL.md must start with YAML frontmatter between --- lines$/, "SKILL.md 必须以两行 --- 之间的 YAML 元信息开头。", "SKILL.md deve começar com metadados YAML entre linhas ---."],
  [/^frontmatter is not valid YAML:.*$/, "开头的 YAML 格式有误，请检查缩进和标点。", "Os metadados YAML são inválidos. Confira a indentação e a pontuação."],
  [/^frontmatter must be a YAML mapping$/, "开头的 YAML 必须使用键值格式。", "Os metadados YAML devem conter pares de chave e valor."],
  [/^unexpected frontmatter fields: (.*) \(allowed: (.*)\)$/, "未知的元信息字段：$1；允许的字段：$2。", "Campos de metadados desconhecidos: $1. Campos permitidos: $2."],
  [/^frontmatter needs a name$/, "元信息中缺少 name。", "Falta o campo name nos metadados."],
  [/^frontmatter needs a description$/, "元信息中缺少 description。", "Falta o campo description nos metadados."],
  [/^name "(.*)" must be 1-64 lowercase letters, digits, and single hyphens, not starting or ending with a hyphen$/, "名称「$1」须为 1–64 个小写字母、数字或单个连字符，不能以连字符开头或结尾。", "O nome “$1” deve ter de 1 a 64 letras minúsculas, números ou hífens isolados, sem hífen no início ou no fim."],
  [/^name "(.*)" must match the folder name "(.*)"$/, "名称「$1」必须与文件夹名「$2」一致。", "O nome “$1” deve corresponder ao nome da pasta “$2”."],
  [/^description is longer than (\d+) characters$/, "description 不能超过 $1 个字符。", "O campo description não pode ultrapassar $1 caracteres."],
  [/^license must be a string$/, "license 必须是字符串。", "O campo license deve ser um texto."],
  [/^compatibility must be a string of at most (\d+) characters$/, "compatibility 必须是最多 $1 个字符的字符串。", "O campo compatibility deve ser um texto de até $1 caracteres."],
  [/^allowed-tools must be a space-separated string$/, "allowed-tools 必须是以空格分隔的字符串。", "O campo allowed-tools deve ser um texto com itens separados por espaços."],
  [/^metadata must be a mapping$/, "metadata 必须使用键值格式。", "O campo metadata deve conter pares de chave e valor."],
  [/^metadata values must be strings$/, "metadata 的值必须是字符串。", "Os valores de metadata devem ser textos."],
  [/^SKILL.md is not valid UTF-8 text$/, "SKILL.md 必须是有效的 UTF-8 文本。", "SKILL.md deve ser um texto UTF-8 válido."],
  [/^"(.*)" is not a path inside the skill \(no absolute paths, drive letters or \.\.\)$/, "路径「$1」不在技能目录内：不允许绝对路径、盘符或 ..。", "O caminho “$1” está fora da pasta da habilidade. Não use caminhos absolutos, letras de unidade ou ..."],
  [/^"(.*)" appears twice$/, "路径「$1」重复。", "O caminho “$1” está duplicado."],
  [/^there is no SKILL.md:.*$/, "上传内容缺少 SKILL.md；请将一个技能的 SKILL.md 放在顶层。", "Falta SKILL.md. Envie uma habilidade com SKILL.md no nível principal."],
  [/^this upload holds (\d+) skills \((.*)\); upload one skill at a time$/, "上传内容包含 $1 个技能（$2）；请一次上传一个。", "O envio contém $1 habilidades ($2). Envie uma por vez."],
  [/^SKILL.md must be at the top level.*\(found (.*)\)$/, "SKILL.md 必须位于上传内容或唯一文件夹的顶层；当前位于 $1。", "SKILL.md deve estar no nível principal do envio ou de sua única pasta. Encontrado em $1."],
  [/^a skill has at most (\d+) files; this has (\d+)$/, "一个技能最多包含 $1 个文件；当前有 $2 个。", "Uma habilidade pode ter até $1 arquivos. Este envio tem $2."],
  [/^(.*) is larger than (.*)$/, "$1 超过 $2 的限制。", "$1 ultrapassa o limite de $2."],
  [/^a skill holds at most (.*); this holds more$/, "技能总大小不能超过 $1。", "O tamanho total da habilidade não pode ultrapassar $1."],
  [/^a ZIP is at most (.*)$/, "ZIP 文件不能超过 $1。", "O arquivo ZIP não pode ultrapassar $1."],
  [/^"(.*)" is the name of a built-in skill; change name in SKILL.md$/, "「$1」是内置技能名；请修改 SKILL.md 中的 name。", "“$1” é o nome de uma habilidade integrada. Altere name em SKILL.md."],
  [/^(?:the file is not a readable ZIP archive|not a ZIP archive)$/, "无法读取 ZIP 文件，请重新打包后上传。", "Não foi possível ler o ZIP. Compacte os arquivos novamente e envie."],
  [/^the archive has (\d+) entries \(at most (\d+)\)$/, "压缩包包含 $1 个条目，最多允许 $2 个。", "O arquivo contém $1 entradas. O máximo é $2."],
  [/^(.*) is encrypted$/, "$1 已加密；请上传未加密的文件。", "$1 está criptografado. Envie arquivos sem criptografia."],
  [/^(.*) uses compression method (.*); zip it again with standard \(deflate\) compression$/, "$1 使用压缩方式 $2；请用标准 deflate 重新打包。", "$1 usa o método de compressão $2. Compacte novamente com deflate padrão."],
  [/^(.*) (?:is an absolute path|points outside the archive)$/, "路径 $1 指向压缩包外，请使用包内相对路径。", "O caminho $1 está fora do arquivo. Use caminhos relativos internos."],
];

export function skillErrorText(reason: string, locale: Locale): string {
  if (locale === "en") return reason;
  for (const [pattern, zh, pt] of REASONS) {
    if (pattern.test(reason)) return reason.replace(pattern, locale === "zh" ? zh : pt);
  }
  // Unknown archive/parser diagnostics remain available in the API, but are not UI copy.
  return locale === "zh" ? "文件格式有误，请检查 SKILL.md 和压缩包后重试。" : "Formato de arquivo inválido. Confira SKILL.md e o arquivo compactado e tente novamente.";
}
