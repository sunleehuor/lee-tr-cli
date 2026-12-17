export type FlatItem = {
  path: string[];
  value: string;
};

export function flattenObject(obj: Record<string, any>, path: string[] = [], result: FlatItem[] = []): FlatItem[] {
  for (const [key, value] of Object.entries(obj)) {
    const currentPath = [...path, key];

    if (typeof value === 'string') {
      result.push({
        path: currentPath,
        value,
      });
    } else if (value && typeof value === 'object') {
      flattenObject(value, currentPath, result);
    }
  }

  return result;
}

export function chunkArray<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];

  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }

  return chunks;
}

export function setValue(obj: Record<string, any>, path: string[], value: any): void {
  let current = obj;

  for (let i = 0; i < path.length - 1; i++) {
    current[path[i]] ??= {};
    current = current[path[i]];
  }

  current[path[path.length - 1]] = value;
}

export function getValueByPath(obj: Record<string, any>, path: string[]): any {
  let current = obj;
  for (const key of path) {
    if (current == null || typeof current !== 'object') {
      return undefined;
    }
    current = current[key];
  }
  return current;
}

/**
 * Deletes the value at a dot path and prunes any parent objects left empty.
 * Returns `true` when the key existed and was removed, otherwise `false`.
 */
export function deleteValueByPath(obj: Record<string, any>, path: string[]): boolean {
  if (path.length === 0) return false;

  const ancestors: Array<{ parent: Record<string, any>; key: string }> = [];
  let current: any = obj;

  for (let i = 0; i < path.length - 1; i++) {
    const key = path[i];
    if (current == null || typeof current !== 'object' || !(key in current)) {
      return false;
    }
    ancestors.push({ parent: current, key });
    current = current[key];
  }

  const leafKey = path[path.length - 1];
  if (current == null || typeof current !== 'object' || !(leafKey in current)) {
    return false;
  }

  delete current[leafKey];

  while (ancestors.length > 0) {
    const { parent, key } = ancestors.pop()!;
    const parentValue = parent[key];
    if (parentValue && typeof parentValue === 'object' && !Array.isArray(parentValue) && Object.keys(parentValue).length === 0) {
      delete parent[key];
    } else {
      break;
    }
  }

  return true;
}

export function unFlattenObject(flat: FlatItem[][]): Record<string, any> {
  const result: Record<string, any> = {};

  for (const batch of flat) {
    for (const { path, value } of batch) {
      let current = result;

      for (let i = 0; i < path.length - 1; i++) {
        const key = path[i];

        if (!(key in current)) {
          current[key] = {};
        }

        current = current[key];
      }

      current[path[path.length - 1]] = value;
    }
  }

  return result;
}
