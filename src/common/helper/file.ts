import fs from 'fs';
import os from 'os';
import path from 'path';
import YAML from 'yaml';
import { loggerError } from './logger';
import sampleDefaultJson from '../data/sample/defaultJson.json';
import sampleDefaultModule from '../data/sample/defaultModule';
import sampleDefaultCommon from '../data/sample/defaultCommon';
import { IConfigStyle, IPackageJson, IPackageJsonConfig, TConfigType, TEndOfLineStyle } from '../data/types/config';
import constant from '../data/constant';

export function readJsonFile(filePath: string): any {
  try {
    const res = fs.readFileSync(filePath, {
      encoding: 'utf8',
    });
    return JSON.parse(res || '{}');
  } catch (e: any) {
    loggerError(`Failed to read JSON file at "${filePath}": ${e?.message}`);
    return undefined;
  }
}

/**
 * Safely reads and parses a YAML file without executing arbitrary code.
 */
export function readYamlFile(filePath: string): any {
  try {
    const res = fs.readFileSync(filePath, {
      encoding: 'utf8',
    });
    const parsed = YAML.parse(res, {
      schema: 'core',
    });
    return parsed || {};
  } catch (e: any) {
    loggerError(`Failed to read YAML file at "${filePath}": ${e?.message}`);
    return undefined;
  }
}

export async function readTextFile(filePath: string): Promise<string> {
  try {
    return await fs.promises.readFile(filePath, {
      encoding: 'utf8',
    });
  } catch (e: any) {
    throw new Error(`Failed to read text file at "${filePath}": ${e?.message}`);
  }
}

export async function isFileExisting(targetPath: string): Promise<boolean> {
  try {
    await fs.promises.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

export function isFileExistingSync(targetPath: string): boolean {
  return fs.existsSync(targetPath);
}

export async function getSampleFile(type: TConfigType = 'json'): Promise<any> {
  try {
    if (type === 'json') return sampleDefaultJson;
    if (type === 'commonjs') return sampleDefaultCommon;
    if (type === 'module') return sampleDefaultModule;
    if (type === 'yaml' || type === 'yml') return {};
    return undefined;
  } catch {
    return undefined;
  }
}

const JS_IDENTIFIER_REGEX = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/;

/**
 * Formats a JS/TS string literal using either single or double quotes with proper escaping.
 */
function formatJsString(value: string, quote: 'single' | 'double'): string {
  const jsonQuoted = JSON.stringify(value);
  if (quote === 'double') {
    return jsonQuoted;
  }
  const inner = jsonQuoted
    .slice(1, -1)
    .replace(/\\(.)/g, (_, ch) => (ch === '"' ? '"' : `\\${ch}`))
    .replace(/'/g, "\\'");
  return `'${inner}'`;
}

/**
 * Recursively serializes a JS/TS value according to the configured quote and indentation style.
 */
function formatJsObject(value: any, style: IConfigStyle, depth = 0): string {
  const indentSize = style.indent ?? constant.FORMAT.SPACE;
  const keyQuote = style.keyQuote ?? 'double';
  const valueQuote = style.valueQuote ?? 'double';
  const useTrailingComma = style.trailingComma === 'es5' || style.trailingComma === 'all';
  const trailing = useTrailingComma ? ',' : '';

  if (value === null || typeof value === 'boolean' || typeof value === 'number') {
    return String(value);
  }
  if (typeof value === 'string') {
    return formatJsString(value, valueQuote);
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    const childIndent = ' '.repeat((depth + 1) * indentSize);
    const closingIndent = ' '.repeat(depth * indentSize);
    const items = value.map((item) => {
      const serialized =
        item === undefined || typeof item === 'function' || typeof item === 'symbol'
          ? 'null'
          : formatJsObject(item, style, depth + 1);
      return `${childIndent}${serialized}`;
    });
    return `[\n${items.join(',\n')}${trailing}\n${closingIndent}]`;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value).filter(
      ([, v]) => v !== undefined && typeof v !== 'function' && typeof v !== 'symbol'
    );
    if (entries.length === 0) return '{}';
    const childIndent = ' '.repeat((depth + 1) * indentSize);
    const closingIndent = ' '.repeat(depth * indentSize);
    const lines = entries.map(([k, v]) => {
      let formattedKey: string;
      if (keyQuote === 'none' && JS_IDENTIFIER_REGEX.test(k)) {
        formattedKey = k;
      } else {
        const fallbackQuote = keyQuote === 'single' ? 'single' : 'double';
        formattedKey = formatJsString(k, fallbackQuote);
      }
      return `${childIndent}${formattedKey}: ${formatJsObject(v, style, depth + 1)}`;
    });
    return `{\n${lines.join(',\n')}${trailing}\n${closingIndent}}`;
  }
  return 'undefined';
}

/**
 * Normalizes line endings in generated content according to `style.endOfLine`.
 */
async function applyEndOfLine(content: string, endOfLine: TEndOfLineStyle | undefined, targetPath: string): Promise<string> {
  if (!endOfLine) return content;

  let targetEol = '\n';
  if (endOfLine === 'crlf') {
    targetEol = '\r\n';
  } else if (endOfLine === 'cr') {
    targetEol = '\r';
  } else if (endOfLine === 'auto') {
    try {
      const existing = await fs.promises.readFile(targetPath, 'utf8');
      const match = existing.match(/\r\n|\r|\n/);
      if (match) targetEol = match[0];
    } catch {
      // New file or unreadable: default to '\n'
    }
  }

  return content.replace(/\r\n|\r|\n/g, targetEol);
}

export async function writeFile(
  type: TConfigType = 'json',
  targetPath: string,
  text: Record<any, any>,
  style?: IConfigStyle
): Promise<void> {
  try {
    let content = '';
    const indent = style?.indent ?? constant.FORMAT.SPACE;
    const hasCustomJsStyle = Boolean(
      style &&
        (style.keyQuote ||
          style.valueQuote ||
          style.indent !== undefined ||
          (style.trailingComma && style.trailingComma !== 'none'))
    );

    if (type === 'json') {
      content = JSON.stringify(text || {}, null, indent);
    } else if (type === 'module') {
      const serialized = hasCustomJsStyle
        ? formatJsObject(text || {}, style!)
        : JSON.stringify(text || {}, null, constant.FORMAT.SPACE);
      content = `export default ${serialized}`;
    } else if (type === 'commonjs') {
      const serialized = hasCustomJsStyle
        ? formatJsObject(text || {}, style!)
        : JSON.stringify(text || {}, null, constant.FORMAT.SPACE);
      content = `module.exports = ${serialized}`;
    } else if (type === 'yaml' || type === 'yml') {
      const yamlOptions: YAML.ToStringOptions = {
        indent,
        lineWidth: 0,
      };
      if (style?.keyQuote === 'single') {
        yamlOptions.defaultKeyType = 'QUOTE_SINGLE';
      } else if (style?.keyQuote === 'double') {
        yamlOptions.defaultKeyType = 'QUOTE_DOUBLE';
      } else if (style?.keyQuote === 'none') {
        yamlOptions.defaultKeyType = 'PLAIN';
      }
      if (style?.valueQuote === 'single') {
        yamlOptions.defaultStringType = 'QUOTE_SINGLE';
        yamlOptions.singleQuote = true;
      } else if (style?.valueQuote === 'double') {
        yamlOptions.defaultStringType = 'QUOTE_DOUBLE';
        yamlOptions.singleQuote = false;
      }
      content = YAML.stringify(text || {}, yamlOptions);
    } else {
      throw new Error(`Invalid write file type`);
    }
    content = await applyEndOfLine(content, style?.endOfLine, targetPath);
    await fs.promises.writeFile(targetPath, content, 'utf8');
  } catch (e: any) {
    throw new Error(`Write file failed for "${targetPath}": ${e?.message}`);
  }
}

export async function writeTempFile(targetPath: string, text: any): Promise<void> {
  try {
    await fs.promises.writeFile(targetPath, JSON.stringify(text || {}, null, constant.FORMAT.SPACE), 'utf8');
  } catch (e: any) {
    throw new Error(`Write temporary file failed for "${targetPath}": ${e?.message}`);
  }
}

export async function deleteFile(targetPath: string): Promise<void> {
  try {
    await fs.promises.rm(targetPath, { force: true });
  } catch (e: any) {
    throw new Error(`Delete file failed for "${targetPath}": ${e?.message}`);
  }
}

export function getConfigFromPackageJson(): IPackageJsonConfig {
  try {
    const pkgPath = path.resolve(process.cwd(), 'package.json');
    if (!fs.existsSync(pkgPath)) {
      return {} as IPackageJsonConfig;
    }
    const json = readJsonFile(pkgPath) as IPackageJson;
    return json?.['lee-tr'] as IPackageJsonConfig;
  } catch {
    return {} as IPackageJsonConfig;
  }
}

export function resolveConfigPath(customPath?: string): string {
  const packageJsonConfig = getConfigFromPackageJson()?.configPath;
  return customPath || packageJsonConfig || path.resolve(process.cwd(), constant.DEFAULT_CONFIG_PATH);
}

export function getBackupFilePath(lang: string): string {
  return path.join(os.tmpdir(), `${constant.PREFIX}-${lang}.json`);
}

export function getLocaleExtension(type: TConfigType = 'json'): string {
  switch (type) {
    case 'json':
      return 'json';
    case 'commonjs':
      return 'js';
    case 'module':
      return 'ts';
    case 'yaml':
      return 'yaml';
    case 'yml':
      return 'yml';
    default:
      return 'json';
  }
}
