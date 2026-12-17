import { siteConfig } from "@/config/site";

/** The DNS records a customer adds to connect a branded subdomain (go.yourbrand.com in the examples). */
export function DnsRecordTable() {
  return (
    <div className="overflow-hidden rounded-2xl border-2 border-line bg-surface text-xs shadow-hard-sm">
      <table className="w-full table-fixed">
        <caption className="sr-only">DNS records to add at your domain provider</caption>
        <thead>
          <tr className="border-b-2 border-line text-left uppercase tracking-[0.1em] text-muted">
            <th scope="col" className="w-[26%] px-4 py-2 font-semibold">Type</th>
            <th scope="col" className="w-[20%] px-4 py-2 font-semibold">Name</th>
            <th scope="col" className="px-4 py-2 font-semibold">Value</th>
          </tr>
        </thead>
        <tbody>
          <tr className="font-mono">
            <td className="px-4 py-3">TXT</td>
            <td className="px-4 py-3 break-all">{`_${siteConfig.name.toLowerCase()}-verify.go`}</td>
            <td className="px-4 py-3 text-muted">Shown in your dashboard</td>
          </tr>
          <tr className="font-mono">
            <td className="px-4 py-3">CNAME</td>
            <td className="px-4 py-3">go</td>
            <td className="px-4 py-3 text-muted">Shown in your dashboard</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
