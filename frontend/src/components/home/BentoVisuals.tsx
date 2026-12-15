import { siteConfig } from "@/config/site";
import { ArrowRightIcon, GlobeIcon } from "@/components/ui/icons";
import { BreakableUrl } from "@/components/ui/BreakableUrl";

/*
 * Small decorative previews for the home page feature tiles.
 * All values are example data; the section caption says so.
 */
const shortName = siteConfig.name.toLowerCase();

const referrers = [
  { name: "Email", share: 38 },
  { name: "Instagram", share: 24 },
  { name: "Direct", share: 17 },
  { name: "LinkedIn", share: 12 },
];

export function AnalyticsVisual() {
  const topShare = referrers[0].share;
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <p className="text-sm font-semibold">Top referrers</p>
        <p className="font-mono text-xs text-muted">8,214 clicks</p>
      </div>
      <ul className="mt-4 space-y-3">
        {referrers.map((referrer, index) => (
          <li key={referrer.name} className="grid grid-cols-[5.5rem_1fr_2.5rem] items-center gap-3 text-sm">
            <span className="truncate text-muted">{referrer.name}</span>
            <span className="h-2.5 rounded-full bg-surface">
              <span
                className={`block h-full rounded-full ${index === 0 ? "bg-accent" : "bg-foreground/60"}`}
                style={{ width: `${(referrer.share / topShare) * 100}%` }}
              />
            </span>
            <span className="text-right font-mono text-xs">{referrer.share}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AliasVisual() {
  return (
    <div className="space-y-2 font-mono text-sm">
      <p className="truncate px-3 py-2 text-muted line-through decoration-muted/60">{shortName}/x7Kq2b</p>
      <p className="rounded-xl bg-accent px-3 py-2 font-medium text-accent-contrast wrap-anywhere">
        <BreakableUrl text={`${shortName}/spring-sale`} />
      </p>
    </div>
  );
}

/** A made-up QR-style pattern: corner markers plus fixed filler cells. Not a scannable code. */
const qrPattern = [
  "1110101110111",
  "1010010101101",
  "1110110110111",
  "0001001010000",
  "1011100110101",
  "0100011001010",
  "1101010111011",
  "0010110100100",
  "1011001011010",
  "0000101101100",
  "1110010110101",
  "1010101001011",
  "1110110101101",
];

export function QrVisual() {
  return (
    <div className="flex justify-center">
      <div className="grid grid-cols-[repeat(13,0.375rem)] gap-[3px] rounded-xl bg-surface p-3">
        {qrPattern.flatMap((row, rowIndex) =>
          [...row].map((cell, cellIndex) => (
            <span
              key={`${rowIndex}-${cellIndex}`}
              className={`size-1.5 rounded-[1.5px] ${cell === "1" ? "bg-foreground" : "bg-transparent"}`}
            />
          )),
        )}
      </div>
    </div>
  );
}

export function DomainVisual() {
  return (
    <div>
      <p className="flex items-center gap-2 rounded-xl border-2 border-line bg-surface px-3 py-2.5 text-sm">
        <GlobeIcon width={16} height={16} className="shrink-0 text-muted" />
        <span className="min-w-0 font-mono wrap-anywhere">
          <span className="font-medium">go.yourbrand.com</span>
          <wbr />
          <span className="text-muted">/launch</span>
        </span>
      </p>
      <p className="mt-3 inline-flex items-center gap-2 text-xs text-muted">
        <span className="size-1.5 rounded-full bg-accent ring-2 ring-accent/40" />
        DNS record verified
      </p>
    </div>
  );
}

export function EditVisual() {
  return (
    <div className="font-mono text-xs">
      <p className="truncate text-muted line-through decoration-muted/60">shop.example.com/sale/spring</p>
      <p className="mt-2 flex items-center gap-1.5 font-medium">
        <ArrowRightIcon width={14} height={14} className="shrink-0" />
        <span className="min-w-0 wrap-anywhere">
          <BreakableUrl text="shop.example.com/sale/summer" />
        </span>
      </p>
      <p className="mt-3 font-sans text-muted wrap-anywhere">Same short link: {shortName}/sale</p>
    </div>
  );
}

const apiSample = `POST /v1/links
{ "url": "https://example.com/launch" }

201 Created
{ "short_url": "${shortName}/launch" }`;

export function ApiVisual() {
  return (
    <pre className="overflow-x-auto rounded-2xl bg-footer p-5 font-mono text-xs leading-relaxed text-footer-foreground">
      <code>{apiSample}</code>
    </pre>
  );
}
