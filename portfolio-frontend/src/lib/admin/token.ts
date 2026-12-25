/**
 * When a token stops working, in milliseconds since 1970, or 0 when this is no token.
 *
 * It only reads what the token says about itself. Whether the token is genuine is
 * something that Django checks with every request.
 */
export function expiresAt(token: string): number {
  try {
    const { exp } = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
    return typeof exp === "number" ? exp * 1000 : 0;
  } catch {
    return 0;
  }
}
