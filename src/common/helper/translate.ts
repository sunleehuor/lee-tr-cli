import { translate as bingTranslate } from 'bing-translate-api';
import googleTranslate from 'translate';
import { TTranslateProvider, TRANSLATE_PROVIDERS } from '../data/types/config';
import { LanguageCode } from '../data/types/lang';
import { loggerError } from './logger';

export interface IGetTranslate {
  text: string;
  from?: LanguageCode;
  to?: LanguageCode;
  provider?: TTranslateProvider;
}

export interface IMaskResult {
  maskedText: string;
  variables: Record<string, string>;
}

/**
 * Protects template interpolation tags like {userName}, {{count}}, and <tag>content</tag>
 * from being mangled or translated by external translation APIs.
 */
export function maskVariables(text: string): IMaskResult {
  const variables: Record<string, string> = {};
  let counter = 0;

  const pattern = /(\{\{[\w.-]+\}\}|\{[\w.-]+\}|%[sdf]|<[a-zA-Z0-9]+>[^<]*<\/[a-zA-Z0-9]+>)/g;
  const maskedText = text.replace(pattern, (match) => {
    const placeholder = `__TR_VAR_${counter++}__`;
    variables[placeholder] = match;
    return placeholder;
  });

  return { maskedText, variables };
}

/**
 * Restores original interpolation tags into the translated text.
 */
export function unmaskVariables(text: string, variables: Record<string, string>): string {
  let result = text;
  for (const [placeholder, original] of Object.entries(variables)) {
    const escaped = placeholder.replace(/_/g, '[_\\s]?');
    const regex = new RegExp(escaped, 'gi');
    result = result.replace(regex, original);
  }
  return result;
}

export async function getTranslate({
  text,
  from = 'auto-detect',
  to = 'en',
  provider = 'bing-translate',
}: IGetTranslate): Promise<string | undefined> {
  if (!TRANSLATE_PROVIDERS.includes(provider)) {
    throw new Error(`Unsupported translation provider "${provider}". Allowed values: ${TRANSLATE_PROVIDERS.join(', ')}.`);
  }

  try {
    const { maskedText, variables } = maskVariables(text);
    const hasVariables = Object.keys(variables).length > 0;
    const textToSend = hasVariables ? maskedText : text;

    let rawResult: string | undefined;
    if (provider === 'google') {
      rawResult = await googleTranslate(textToSend, to);
    } else {
      const tran = await bingTranslate(textToSend, from, to);
      rawResult = tran?.translation;
    }

    if (!rawResult) return undefined;

    return hasVariables ? unmaskVariables(rawResult, variables) : rawResult;
  } catch (e: any) {
    throw new Error(e?.message);
  }
}

/**
 * Recursively translates all string values in a nested object or array into the target language.
 * Preserves non-string primitives (numbers, booleans, null).
 */
export async function translateNestedObject(
  data: Record<string, any>,
  targetLocale: LanguageCode,
  sourceLocale: LanguageCode = 'auto-detect',
  provider: TTranslateProvider = 'bing-translate'
): Promise<Record<string, any>> {
  async function translateObject(obj: any): Promise<any> {
    const result: any = Array.isArray(obj) ? [] : {};

    for (const [key, value] of Object.entries(obj)) {
      if (typeof value === 'string') {
        try {
          const translated = await getTranslate({
            text: value,
            from: sourceLocale,
            to: targetLocale,
            provider,
          });

          result[key] = translated ?? value;
        } catch (e: any) {
          loggerError(`Translation failed for "${value}" to "${targetLocale}": ${e?.message}`);
          throw e;
        }
      } else if (value && typeof value === 'object') {
        result[key] = await translateObject(value);
      } else {
        result[key] = value;
      }
    }
    return result;
  }

  return translateObject(data);
}
