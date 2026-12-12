// The Vobiz mark (small quarter-disc and a larger curved wing) with the lowercase wordmark. The mark keeps the brand orange in both themes.
export default function VobizLogo({ size = 18, word = true }: { size?: number; word?: boolean }) {
  return (
    <span className="vlogo" style={{ fontSize: size }}>
      <svg viewBox="0 0 419 299" width={size * 1.4} height={size} aria-hidden="true"><path d="M0 150V2A148 148 0 0 1 148 150Z" fill="#ea6d00" /><path d="M120 299A299 299 0 0 1 419 0V155A144 144 0 0 0 275 299Z" fill="#e83c00" /></svg>
      {word && <span className="vword">vobiz</span>}
    </span>
  );
}
