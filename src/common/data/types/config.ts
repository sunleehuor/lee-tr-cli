import { LanguageCode } from './lang';

export type TConfigType = 'module' | 'json' | 'commonjs' | 'yaml' | 'yml';

export interface IConfig {
  type: TConfigType;
  defaultLocale: string;
  locales: Array<{
    lang: LanguageCode;
    file: string;
  }>;
  localePath: string;
}

export interface IPackageJsonConfig {
  configPath: string;
}

export interface IPackageJson {
  'lee-tr': IPackageJsonConfig;
}
