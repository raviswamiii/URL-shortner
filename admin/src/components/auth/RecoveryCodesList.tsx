import { CopyableValue } from "@/components/ui/CopyableValue";

/**
 * Recovery codes, shown once. Each one opens the panel once instead of an authenticator code, for
 * when the phone is lost. Only their hashes are stored, so they can't be shown again.
 */
export function RecoveryCodesList({ codes }: { codes: string[] }) {
  return <CopyableValue value={codes.join("\n")} label="recovery codes" />;
}
