import type { LanguageRegistration } from "shiki/core";
import grammar_bash from "shiki/langs/bash.mjs";
import grammar_c from "shiki/langs/c.mjs";
import grammar_clojure from "shiki/langs/clojure.mjs";
import grammar_cmake from "shiki/langs/cmake.mjs";
import grammar_cpp from "shiki/langs/cpp.mjs";
import grammar_csharp from "shiki/langs/csharp.mjs";
import grammar_css from "shiki/langs/css.mjs";
import grammar_dart from "shiki/langs/dart.mjs";
import grammar_diff from "shiki/langs/diff.mjs";
import grammar_dockerfile from "shiki/langs/dockerfile.mjs";
import grammar_elixir from "shiki/langs/elixir.mjs";
import grammar_go from "shiki/langs/go.mjs";
import grammar_graphql from "shiki/langs/graphql.mjs";
import grammar_haskell from "shiki/langs/haskell.mjs";
import grammar_html from "shiki/langs/html.mjs";
import grammar_ini from "shiki/langs/ini.mjs";
import grammar_java from "shiki/langs/java.mjs";
import grammar_javascript from "shiki/langs/javascript.mjs";
import grammar_json from "shiki/langs/json.mjs";
import grammar_julia from "shiki/langs/julia.mjs";
import grammar_kotlin from "shiki/langs/kotlin.mjs";
import grammar_lua from "shiki/langs/lua.mjs";
import grammar_makefile from "shiki/langs/makefile.mjs";
import grammar_markdown from "shiki/langs/markdown.mjs";
import grammar_perl from "shiki/langs/perl.mjs";
import grammar_php from "shiki/langs/php.mjs";
import grammar_python from "shiki/langs/python.mjs";
import grammar_r from "shiki/langs/r.mjs";
import grammar_ruby from "shiki/langs/ruby.mjs";
import grammar_rust from "shiki/langs/rust.mjs";
import grammar_scala from "shiki/langs/scala.mjs";
import grammar_scss from "shiki/langs/scss.mjs";
import grammar_sql from "shiki/langs/sql.mjs";
import grammar_swift from "shiki/langs/swift.mjs";
import grammar_terraform from "shiki/langs/terraform.mjs";
import grammar_toml from "shiki/langs/toml.mjs";
import grammar_tsx from "shiki/langs/tsx.mjs";
import grammar_typescript from "shiki/langs/typescript.mjs";
import grammar_xml from "shiki/langs/xml.mjs";
import grammar_yaml from "shiki/langs/yaml.mjs";
import type { CodeLanguage } from "./types.ts";

export interface CodeLanguageDefinition {
  language: CodeLanguage;
  name: CodeLanguage;
  aliases: readonly string[];
  grammar: LanguageRegistration[];
}

export const PLAIN_LANGUAGE_NAMES: readonly string[] = ["text", "plain", "plaintext"];

export const CODE_LANGUAGES: readonly CodeLanguageDefinition[] = [
  { language: "bash", name: "bash", aliases: ["sh", "shell", "zsh"], grammar: grammar_bash },
  { language: "c", name: "c", aliases: [], grammar: grammar_c },
  {
    language: "clojure",
    name: "clojure",
    aliases: ["clj", "cljs", "cljc"],
    grammar: grammar_clojure,
  },
  { language: "cmake", name: "cmake", aliases: [], grammar: grammar_cmake },
  { language: "cpp", name: "cpp", aliases: ["c++", "cxx"], grammar: grammar_cpp },
  { language: "csharp", name: "csharp", aliases: ["c#", "cs", "csharp"], grammar: grammar_csharp },
  { language: "css", name: "css", aliases: [], grammar: grammar_css },
  { language: "dart", name: "dart", aliases: [], grammar: grammar_dart },
  { language: "diff", name: "diff", aliases: ["patch"], grammar: grammar_diff },
  { language: "dockerfile", name: "dockerfile", aliases: ["docker"], grammar: grammar_dockerfile },
  { language: "elixir", name: "elixir", aliases: ["ex", "exs"], grammar: grammar_elixir },
  { language: "go", name: "go", aliases: ["golang"], grammar: grammar_go },
  { language: "graphql", name: "graphql", aliases: ["gql"], grammar: grammar_graphql },
  { language: "haskell", name: "haskell", aliases: ["hs"], grammar: grammar_haskell },
  { language: "html", name: "html", aliases: ["htm"], grammar: grammar_html },
  { language: "ini", name: "ini", aliases: ["cfg"], grammar: grammar_ini },
  { language: "java", name: "java", aliases: [], grammar: grammar_java },
  { language: "javascript", name: "javascript", aliases: ["js"], grammar: grammar_javascript },
  { language: "json", name: "json", aliases: [], grammar: grammar_json },
  { language: "julia", name: "julia", aliases: ["jl"], grammar: grammar_julia },
  { language: "kotlin", name: "kotlin", aliases: ["kt", "kts"], grammar: grammar_kotlin },
  { language: "lua", name: "lua", aliases: [], grammar: grammar_lua },
  { language: "makefile", name: "makefile", aliases: ["make", "mk"], grammar: grammar_makefile },
  { language: "markdown", name: "markdown", aliases: ["md"], grammar: grammar_markdown },
  { language: "perl", name: "perl", aliases: ["pl", "pm"], grammar: grammar_perl },
  { language: "php", name: "php", aliases: [], grammar: grammar_php },
  { language: "python", name: "python", aliases: ["py"], grammar: grammar_python },
  { language: "r", name: "r", aliases: [], grammar: grammar_r },
  { language: "ruby", name: "ruby", aliases: ["rb"], grammar: grammar_ruby },
  { language: "rust", name: "rust", aliases: ["rs"], grammar: grammar_rust },
  { language: "scala", name: "scala", aliases: ["sc"], grammar: grammar_scala },
  { language: "scss", name: "scss", aliases: [], grammar: grammar_scss },
  { language: "sql", name: "sql", aliases: [], grammar: grammar_sql },
  { language: "swift", name: "swift", aliases: [], grammar: grammar_swift },
  {
    language: "terraform",
    name: "terraform",
    aliases: ["hcl", "tf", "tfvars"],
    grammar: grammar_terraform,
  },
  { language: "toml", name: "toml", aliases: [], grammar: grammar_toml },
  { language: "typescript", name: "typescript", aliases: ["ts"], grammar: grammar_typescript },
  {
    language: "typescriptreact",
    name: "typescriptreact",
    aliases: ["tsx", "typescript-react"],
    grammar: grammar_tsx,
  },
  { language: "xml", name: "xml", aliases: [], grammar: grammar_xml },
  { language: "yaml", name: "yaml", aliases: ["yml"], grammar: grammar_yaml },
];
