import Link from "next/link";
import { DataTable } from "@/components/shared/DataTable";
import { DocLayout } from "@/components/shared/DocLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { CodeBlock, InlineCode } from "@/components/ui/Code";
import { StatusPill, type StatusTone } from "@/components/ui/StatusPill";
import { highlightClass } from "@/components/ui/styles";
import { siteConfig } from "@/config/site";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  title: "API documentation",
  description: `Create and manage short links and read click statistics with the ${siteConfig.name} REST API.`,
  path: "/api-docs",
});

/** Placeholder until the API is deployed and has a real address. */
const baseUrl = "https://api.example.com/v1";

type HttpMethod = "GET" | "POST" | "PATCH" | "DELETE";

const methodTones: Record<HttpMethod, StatusTone> = {
  GET: "neutral",
  POST: "positive",
  PATCH: "neutral",
  DELETE: "attention",
};

const endpoints: { method: HttpMethod; path: string; description: string }[] = [
  { method: "POST", path: "/links", description: "Create a short link." },
  { method: "GET", path: "/links", description: "List your links. Supports search, tag filters and paging." },
  { method: "GET", path: "/links/{id}", description: "Get one link." },
  { method: "PATCH", path: "/links/{id}", description: "Change a link's destination, alias, tags or expiry." },
  { method: "DELETE", path: "/links/{id}", description: "Delete a link. It stops redirecting." },
  { method: "GET", path: "/links/{id}/stats", description: "Get click statistics for a link." },
];

const createRequest = `curl -X POST ${baseUrl}/links \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "url": "https://example.com/spring-sale?utm_source=newsletter",
    "alias": "spring-sale",
    "tags": ["newsletter"],
    "expires_at": null
  }'`;

const createResponse = `{
  "id": "lnk_8f2k1q",
  "short_url": "https://${siteConfig.name.toLowerCase()}/spring-sale",
  "url": "https://example.com/spring-sale?utm_source=newsletter",
  "alias": "spring-sale",
  "domain": null,
  "tags": ["newsletter"],
  "expires_at": null,
  "created_at": "2026-12-15T09:30:00Z"
}`;

const statsResponse = `{
  "link_id": "lnk_8f2k1q",
  "from": "2026-11-15",
  "to": "2026-12-15",
  "total_clicks": 1284,
  "clicks_by_day": [{ "date": "2026-12-14", "clicks": 96 }],
  "referrers": [{ "name": "newsletter.example.com", "clicks": 512 }],
  "countries": [{ "code": "GB", "clicks": 403 }],
  "devices": [{ "type": "mobile", "clicks": 811 }]
}`;

const errorResponse = `{
  "error": {
    "code": "alias_taken",
    "message": "The alias \\"spring-sale\\" is already in use."
  }
}`;

const sections = [
  {
    id: "overview",
    title: "Overview",
    content: (
      <>
        <p>
          The {siteConfig.name} API is a REST API that uses JSON for requests and responses. Use it to create and
          manage short links from your own apps and to read their click statistics.
        </p>
        <p>
          Every request goes to the base URL <InlineCode>{baseUrl}</InlineCode>. This address is a placeholder until
          the API launches.
        </p>
      </>
    ),
  },
  {
    id: "authentication",
    title: "Authentication",
    content: (
      <>
        <p>
          Create an API key in your account settings, then send it in the <InlineCode>Authorization</InlineCode>{" "}
          header of every request:
        </p>
        <CodeBlock code="Authorization: Bearer YOUR_API_KEY" />
        <p>
          Keep keys secret: never put them in front-end code or public repositories. If a key leaks, revoke it and
          create a new one.
        </p>
      </>
    ),
  },
  {
    id: "endpoints",
    title: "Endpoints",
    content: (
      <DataTable
        caption="API endpoints"
        columns={["Method", "Path", "What it does"]}
        rows={endpoints.map(({ method, path, description }) => [
          <StatusPill key="method" tone={methodTones[method]}>
            {method}
          </StatusPill>,
          <InlineCode key="path">{path}</InlineCode>,
          description,
        ])}
      />
    ),
  },
  {
    id: "create-link",
    title: "Create a link",
    content: (
      <>
        <p>
          Only <InlineCode>url</InlineCode> is required. Leave out <InlineCode>alias</InlineCode> to get a generated
          code, and set <InlineCode>expires_at</InlineCode> to a date, or to <InlineCode>null</InlineCode> for a link
          that never expires.
        </p>
        <CodeBlock label="Request" code={createRequest} />
        <CodeBlock label="Response · 201 Created" code={createResponse} />
      </>
    ),
  },
  {
    id: "link-object",
    title: "The link object",
    content: (
      <DataTable
        caption="Fields of the link object"
        columns={["Field", "Type", "Description"]}
        rows={[
          [<InlineCode key="f">id</InlineCode>, "string", "Unique ID of the link."],
          [<InlineCode key="f">short_url</InlineCode>, "string", "The full short link to share."],
          [<InlineCode key="f">url</InlineCode>, "string", "The destination address."],
          [<InlineCode key="f">alias</InlineCode>, "string", "The code after the domain, generated or chosen."],
          [<InlineCode key="f">domain</InlineCode>, "string or null", "Your branded domain, if the link uses one."],
          [<InlineCode key="f">tags</InlineCode>, "string[]", "Labels for organising links."],
          [<InlineCode key="f">expires_at</InlineCode>, "date or null", "When the link stops working. Null means never."],
          [<InlineCode key="f">created_at</InlineCode>, "date", "When the link was created."],
        ]}
      />
    ),
  },
  {
    id: "statistics",
    title: "Statistics",
    content: (
      <>
        <p>
          <InlineCode>GET /links/{"{id}"}/stats</InlineCode> returns clicks for a date range. Pass{" "}
          <InlineCode>from</InlineCode> and <InlineCode>to</InlineCode> as dates; history is available for up to 2
          years, depending on your plan.
        </p>
        <CodeBlock label="Response · 200 OK" code={statsResponse} />
      </>
    ),
  },
  {
    id: "errors",
    title: "Errors",
    content: (
      <>
        <p>Errors use standard HTTP status codes and a JSON body with a code you can check in your app.</p>
        <DataTable
          caption="Error status codes"
          columns={["Status", "Code", "Meaning"]}
          rows={[
            ["400", <InlineCode key="c">invalid_url</InlineCode>, "The URL is missing or not a valid web address."],
            ["401", <InlineCode key="c">unauthorized</InlineCode>, "The API key is missing or invalid."],
            ["403", <InlineCode key="c">forbidden</InlineCode>, "Your plan or key doesn't allow this action."],
            ["404", <InlineCode key="c">not_found</InlineCode>, "No link with that ID belongs to your account."],
            ["409", <InlineCode key="c">alias_taken</InlineCode>, "The alias is already in use."],
            ["429", <InlineCode key="c">rate_limited</InlineCode>, "Too many requests. Wait and try again."],
          ]}
        />
        <CodeBlock label="Response · 409 Conflict" code={errorResponse} />
      </>
    ),
  },
  {
    id: "rate-limits",
    title: "Rate limits",
    content: (
      <p>
        Each API key can make a limited number of requests per minute. When you go over the limit you get a{" "}
        <InlineCode>429</InlineCode> response with a <InlineCode>Retry-After</InlineCode> header that says how many
        seconds to wait. The limits for each plan will be published when the API launches.
      </p>
    ),
  },
  {
    id: "help",
    title: "Need help?",
    content: (
      <p>
        Questions about the API? Use the <Link href="/contact">contact page</Link> and choose &quot;API and
        developers&quot;.
      </p>
    ),
  },
];

export default function ApiDocsPage() {
  return (
    <>
      <PageHeader
        eyebrow="API documentation"
        title={
          <>
            Build with the
            <br />
            <span className={highlightClass}>API</span>
          </>
        }
        description="Create and manage short links and read click statistics from your own code."
      />

      <DocLayout
        navLabel="API documentation sections"
        sections={sections}
        intro={
          <p className="mb-10 rounded-2xl border-2 border-line bg-pink/40 px-5 py-4 text-sm leading-relaxed dark:bg-pink/15">
            <strong className="font-semibold">Preview.</strong> The API isn&apos;t available yet. Endpoints and fields
            may change before launch.
          </p>
        }
      />
    </>
  );
}
