/**
 * The only place colour literals are allowed. Everything else uses Fluent `tokens`.
 * A QR code stays dark on light in every theme, or phone cameras can't read it.
 */
export const qrColors = { dark: '#000000ff', light: '#ffffffff' } as const;
