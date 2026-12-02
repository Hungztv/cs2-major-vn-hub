/**
 * Backend Sanitizer — ZERO TOLERANCE VN Legal Compliance.
 * Recursively strips any key related to betting, odds, bookmakers, or gambling
 * from third-party API payloads BEFORE normalization, DB upsert, or caching.
 */

const FORBIDDEN_KEY_PATTERN =
  /(^|[_-])(odds|bet|bets|betting|bookmaker|bookmakers|wager|wagers|handicap|gambl\w*|casino|parlay|moneyline|affiliate_bet|ggbet\w*|gg_bet)|(odds|betting|bookmaker|ggbet)/i;

/** Checks if a key name is forbidden under VN legal rules. */
export function isForbiddenBettingKey(key: string): boolean {
  return FORBIDDEN_KEY_PATTERN.test(key);
}

/**
 * Recursively clones an unknown JSON payload while stripping every forbidden
 * betting/odds field at any nesting depth.
 */
export function stripBettingFields<T>(input: T): T {
  if (input === null || input === undefined) {
    return input;
  }

  if (Array.isArray(input)) {
    return input.map((item) => stripBettingFields(item)) as unknown as T;
  }

  if (typeof input === "object") {
    const clean: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(
      input as Record<string, unknown>,
    )) {
      if (isForbiddenBettingKey(key)) {
        continue;
      }
      clean[key] = stripBettingFields(value);
    }
    return clean as T;
  }

  return input;
}
