/** Student uniforms a survivor can wear. Cosmetic only. */
export const LOOKS = ["trousers", "skirt"] as const;
export type Look = (typeof LOOKS)[number];

export function isLook(value: unknown): value is Look {
  return LOOKS.some((look) => look === value);
}
