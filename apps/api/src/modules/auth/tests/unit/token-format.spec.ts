import { describe, expect, it } from "vitest";

import {
  API_TOKEN_PREFIX_LENGTH,
  API_TOKEN_SECRET_LENGTH,
  generateApiToken,
  normalizeApiTokenCredential,
  parseApiToken,
  parseApiTokenCredential,
  safeParseApiToken
} from "../../domain/api-token.js";
import { InvalidApiTokenFormatError } from "../../domain/errors.js";
import { buildRawApiToken } from "../builders.js";

describe("API token format", () => {
  it("parses a valid raw token", () => {
    const rawToken = buildRawApiToken();
    const parsed = parseApiToken(rawToken);

    expect(parsed.rawToken).toBe(rawToken);
    expect(parsed.tokenPrefix).toBe("vhat_0123abcd4567");
    expect(parsed.tokenPrefix).toHaveLength(API_TOKEN_PREFIX_LENGTH);
    expect(parsed.secret).toHaveLength(API_TOKEN_SECRET_LENGTH);
  });

  it("parses bearer credentials", () => {
    const rawToken = buildRawApiToken();

    expect(normalizeApiTokenCredential(`Bearer ${rawToken}`)).toBe(rawToken);
    expect(parseApiTokenCredential(`bearer ${rawToken}`).tokenPrefix).toBe("vhat_0123abcd4567");
  });

  it("rejects malformed tokens", () => {
    expect(() => parseApiToken("")).toThrow(InvalidApiTokenFormatError);
    expect(() => parseApiToken("vhat_0123abcd4567_short")).toThrow(InvalidApiTokenFormatError);
    expect(() => parseApiToken("wrong_0123abcd4567_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")).toThrow(
      InvalidApiTokenFormatError
    );
    expect(() => parseApiTokenCredential(`Bearer ${buildRawApiToken()} extra`)).toThrow(InvalidApiTokenFormatError);
  });

  it("returns safe parse failures without throwing", () => {
    const result = safeParseApiToken("invalid");

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBeInstanceOf(InvalidApiTokenFormatError);
    }
  });

  it("generates parseable tokens", () => {
    const generated = generateApiToken();

    expect(generated.tokenPrefix).toHaveLength(API_TOKEN_PREFIX_LENGTH);
    expect(generated.secret).toHaveLength(API_TOKEN_SECRET_LENGTH);
    expect(parseApiToken(generated.rawToken)).toEqual(generated);
  });
});

