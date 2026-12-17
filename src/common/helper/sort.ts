/** Returns true when a value is a non-array object that can be traversed recursively. */
function isPlainObject(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Reorders the keys of `target` to follow the key order of `reference`.
 *
 * Nested objects are sorted recursively. Keys that exist in `target` but not in
 * `reference` are kept and appended at the end of their object in their original
 * relative order, so no translations are lost. Arrays are treated as values and
 * never reordered.
 */
export function sortObjectByReference(
  target: Record<string, any>,
  reference: Record<string, any>
): Record<string, any> {
  if (!isPlainObject(target) || !isPlainObject(reference)) {
    return target;
  }

  const result: Record<string, any> = {};
  const referenceKeys = new Set(Object.keys(reference));

  for (const key of Object.keys(reference)) {
    if (!Object.prototype.hasOwnProperty.call(target, key)) {
      continue;
    }

    const targetValue = target[key];
    const referenceValue = reference[key];
    result[key] =
      isPlainObject(targetValue) && isPlainObject(referenceValue)
        ? sortObjectByReference(targetValue, referenceValue)
        : targetValue;
  }

  for (const key of Object.keys(target)) {
    if (!referenceKeys.has(key)) {
      result[key] = target[key];
    }
  }

  return result;
}
