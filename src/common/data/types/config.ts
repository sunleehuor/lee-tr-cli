import { LanguageCode } from './lang';

export type TConfigType = 'module' | 'json' | 'commonjs' | 'yaml' | 'yml';

export type TKeyQuoteStyle = 'single' | 'double' | 'none';
export type TValueQuoteStyle = 'single' | 'double';
export type TTrailingCommaStyle = 'none' | 'es5' | 'all';
export type TEndOfLineStyle = 'lf' | 'crlf' | 'cr' | 'auto';

export interface IConfigStyle {
  keyQuote?: TKeyQuoteStyle;
  valueQuote?: TValueQuoteStyle;
  indent?: number;
  trailingComma?: TTrailingCommaStyle;
  endOfLine?: TEndOfLineStyle;
}

export interface IConfig {
  type: TConfigType;
  defaultLocale: string;
  locales: Array<{
    lang: LanguageCode;
    file: string;
  }>;
  localePath: string;
  /** Maximum character length of each dot-separated key segment. Defaults to 25. */
  keyLength?: number;
  style?: IConfigStyle;
}

export interface IPackageJsonConfig {
  configPath: string;
}

export interface IPackageJson {
  'lee-tr': IPackageJsonConfig;
}
