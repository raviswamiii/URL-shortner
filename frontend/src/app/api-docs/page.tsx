import Link from "next/link";
import apiEndpoints from "@/content/apiEndpoints.json";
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
  description: `Create and manage short links and read click analytics with the ${siteConfig.name} REST API.`,
  path: "/api-docs",
});

type HttpMethod = "GET" | "POST" | "PATCH" | "DELETE";

/**
 * The endpoints that accept API keys. A backend test (test_documented_endpoints_match_the_routes_that_take_keys)
 * checks this list against the API's routes, so the two can't drift apart.
 */
const endpoints = apiEndpoints.endpoints as {
  id: string;
  method: HttpMethod;
  path: string;
  access: "read" | "full";
  summary: string;
}[];

const baseUrl = siteConfig.apiUrl;

const methodTones: Record<HttpMethod, StatusTone> = {
  GET: "neutral",
  POST: "positive",
  PATCH: "neutral",
  DELETE: "attention",
};

// The samples follow real responses; ids, codes and dates are examples.
const createRequest = `curl -X POST ${baseUrl}/api/v1/links \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "url": "https://example.com/spring-sale?utm_source=newsletter",
    "alias": "spring-sale",
    "tags": ["newsletter"]
  }'`;

const linkObject = `{
  "id": 165,
  "short_code": "spring-sale",
  "short_url": "${baseUrl}/spring-sale",
  "url": "https://example.com/spring-sale?utm_source=newsletter",
  "user_id": 44,
  "domain_id": null,
  "tags": ["newsletter"],
  "expires_at": null,
  "status": "active",
  "created_at": "2026-12-17T13:12:40.500278Z",
  "updated_at": null,
  "click_count": 0
}`;

const availabilityRequest = `curl "${baseUrl}/api/v1/links/availability?alias=spring-sale" \\
  -H "Authorization: Bearer YOUR_API_KEY"`;

const availabilityResponse = `{
  "alias": "spring-sale",
  "available": false,
  "reason": "That alias is already taken. Choose another one."
}`;

const listRequest = `curl "${baseUrl}/api/v1/links?tag=newsletter&page=1&page_size=20" \\
  -H "Authorization: Bearer YOUR_API_KEY"`;

const listResponse = `{
  "items": [ /* link objects, newest first */ ],
  "total": 1,
  "page": 1,
  "page_size": 20
}`;

const updateRequest = `curl -X PATCH ${baseUrl}/api/v1/links/165 \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{ "tags": ["newsletter", "spring"], "expires_at": "2027-06-30T23:59:00Z" }'`;

const deleteRequest = `curl -X DELETE ${baseUrl}/api/v1/links/165 \\
  -H "Authorization: Bearer YOUR_API_KEY"`;

const analyticsRequest = `curl "${baseUrl}/api/v1/links/165/analytics?start=2026-12-01&end=2026-12-17&tz=UTC&interval=day" \\
  -H "Authorization: Bearer YOUR_API_KEY"`;

const analyticsResponse = `{
  "range": { "start": "2026-12-01", "end": "2026-12-17", "tz": "UTC", "interval": "day" },
  "total_clicks": 42,
  "timeline": [{ "period": "2026-12-01", "clicks": 3 }, ...],
  "referrers": { "items": [{ "value": "newsletter.example.com", "clicks": 18 }], "other": 0 },
  "countries": { "items": [{ "value": "GB", "clicks": 20 }], "other": 4 },
  "cities": { "items": [{ "value": "London", "country_code": "GB", "clicks": 9 }], "other": 15 },
  "languages": { "items": [...], "other": 0 },
  "devices": { "items": [...], "other": 0 },
  "operating_systems": { "items": [...], "other": 0 },
  "browsers": { "items": [...], "other": 0 },
  "by_weekday_hour": [[0, 0, ...], ...],
  "top_links": null
}`;

const errorResponse = `{ "detail": "That alias is already taken. Choose another one." }`;

const validationResponse = `{
  "detail": [
    {
      "type": "value_error",
      "loc": ["body", "url"],
      "msg": "Value error, URL must not contain spaces or control characters.",
      "input": "not a url"
    }
  ]
}`;

const rateLimitHeaders = `X-RateLimit-Limit: 60
X-RateLimit-Remaining: 59`;

function field(name: string) {
  return <InlineCode key={name}>{name}</InlineCode>;
}

const sections = [
  {
    id: "overview",
    title: "Overview",
    content: (
      <>
        <p>
          The {siteConfig.name} API is a REST API that uses JSON for requests and responses. Use it to create and
          manage short links from your own scripts and apps, and to read their click analytics.
        </p>
        <p>
          Every path below starts with <InlineCode>/api/v1</InlineCode> and goes to <InlineCode>{baseUrl}</InlineCode>.
          Dates and times use ISO 8601; times are in UTC.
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
          Create a key on the <Link href="/dashboard/api-keys">API keys</Link> page of your dashboard, then send it in
          the <InlineCode>Authorization</InlineCode> header of every request:
        </p>
        <CodeBlock code="Authorization: Bearer YOUR_API_KEY" />
        <ul>
          <li>
            <strong>Read only</strong> keys can list and read links, analytics, tags and domains, and check aliases.{" "}
            <strong>Full access</strong> keys can also create, change and delete links.
          </li>
          <li>
            The key is shown once, when you create it. Only a fingerprint of it is stored, so a lost key can&apos;t be
            shown again: revoke it and create a new one.
          </li>
          <li>
            Keep keys on your server or in your app&apos;s secret settings. Never put them in web pages, browser
            JavaScript or public repositories.
          </li>
          <li>
            Revoking a key stops it at once. Keys keep working after a password change, unless you choose to revoke them
            all when you change it in Settings.
          </li>
          <li>
            A request with a missing, wrong or revoked key gets <InlineCode>401</InlineCode>; it is never treated as an
            anonymous request. Keys work only on the endpoints listed below.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "endpoints",
    title: "Endpoints",
    content: (
      <DataTable
        caption="API endpoints"
        columns={["Method", "Path", "Key access", "What it does"]}
        minWidth="44rem"
        rows={endpoints.map(({ method, path, access, summary }) => [
          <StatusPill key="method" tone={methodTones[method]}>
            {method}
          </StatusPill>,
          <InlineCode key="path">{path}</InlineCode>,
          access === "full" ? "Full" : "Read or full",
          summary,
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
          Needs a full-access key. Only {field("url")} is required. Leave out {field("alias")} to get a generated code
          (aliases are 3 to 50 characters). {field("tags")} takes up to 10 tags. Set {field("expires_at")} to a future
          time, to <InlineCode>null</InlineCode> for a link that never expires, or leave it out to use your
          account&apos;s default expiration. {field("domain_id")} publishes the link on one of your verified domains.
        </p>
        <CodeBlock label="Request" code={createRequest} />
        <CodeBlock label="Response · 201 Created" code={linkObject} />
        <p>Every response to a request made with a key also carries the key&apos;s rate limit:</p>
        <CodeBlock label="Response headers" code={rateLimitHeaders} />
        <p>
          To check an alias first, call <InlineCode>GET /api/v1/links/availability</InlineCode> with {field("alias")}{" "}
          and, for a branded domain, {field("domain_id")}. Any key can use it. {field("available")} says whether the
          alias is valid and free on that domain; when it isn&apos;t, {field("reason")} says why. Creating a link with a
          taken alias still answers <InlineCode>409</InlineCode>, since someone may take it in between.
        </p>
        <CodeBlock label="Request" code={availabilityRequest} />
        <CodeBlock label="Response · 200 OK" code={availabilityResponse} />
      </>
    ),
  },
  {
    id: "list-links",
    title: "List and read links",
    content: (
      <>
        <p>
          <InlineCode>GET /api/v1/links</InlineCode> returns one page of your links (deleted links excluded).{" "}
          <InlineCode>GET /api/v1/links/{"{link_id}"}</InlineCode> returns one link object.
        </p>
        <DataTable
          caption="Query parameters for listing links"
          columns={["Parameter", "Values", "Description"]}
          rows={[
            [field("q"), "text", "Searches the alias and the destination."],
            [field("tag"), "text", "Only links with this tag."],
            [field("status"), "all, active, expiring, expired", "Expiring: active and ending within 7 days. Default all."],
            [field("sort"), "newest, oldest, alias, expiring", "Default newest."],
            [field("page"), "1 or more", "Default 1."],
            [field("page_size"), "1 to 100", "Default 20."],
          ]}
        />
        <CodeBlock label="Request" code={listRequest} />
        <CodeBlock label="Response · 200 OK" code={listResponse} />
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
          [field("id"), "integer", "The link's id, used in the paths above."],
          [field("short_code"), "string", "The code after the domain, generated or chosen."],
          [field("short_url"), "string", "The full short link to share."],
          [field("url"), "string", "The destination address."],
          [field("user_id"), "integer", "Your account's id."],
          [field("domain_id"), "integer or null", "Your branded domain, or null for the default domain."],
          [field("tags"), "string[]", "Labels for organising links."],
          [field("expires_at"), "date-time or null", "When the link stops working. Null means never."],
          [field("status"), "string", "active, expired or disabled."],
          [field("created_at"), "date-time", "When the link was created."],
          [field("updated_at"), "date-time or null", "When the link was last changed."],
          [field("click_count"), "integer", "Clicks so far, bots excluded."],
        ]}
      />
    ),
  },
  {
    id: "update-link",
    title: "Update or delete a link",
    content: (
      <>
        <p>
          Needs a full-access key. Send only the fields to change: {field("url")}, {field("alias")}, {field("tags")}{" "}
          (replaces the list) or {field("expires_at")} (<InlineCode>null</InlineCode> removes the expiration). The
          response is the updated link object.
        </p>
        <CodeBlock label="Request" code={updateRequest} />
        <p>
          Deleting answers <InlineCode>204 No Content</InlineCode>. The short URL stops working and the link leaves
          your lists; this can&apos;t be undone.
        </p>
        <CodeBlock label="Request" code={deleteRequest} />
      </>
    ),
  },
  {
    id: "analytics",
    title: "Analytics",
    content: (
      <>
        <p>
          <InlineCode>GET /api/v1/links/{"{link_id}"}/analytics</InlineCode> covers one link;{" "}
          <InlineCode>GET /api/v1/analytics</InlineCode> covers all your links and adds {field("top_links")}. Both take
          the same parameters:
        </p>
        <DataTable
          caption="Query parameters for analytics"
          columns={["Parameter", "Values", "Description"]}
          rows={[
            [field("start"), "YYYY-MM-DD", "First day. Default 30 days ago; at most 2 years back."],
            [field("end"), "YYYY-MM-DD", "Last day, inclusive. Default today."],
            [field("tz"), "time zone", "An IANA name such as Europe/London. Default UTC."],
            [field("interval"), "day, week, month", "How the timeline is grouped. Default day."],
          ]}
        />
        <p>
          Each breakdown lists the 10 most-clicked values, most first, and counts the rest in {field("other")}. A null{" "}
          {field("value")} means unknown; for referrers it means a direct visit. {field("by_weekday_hour")} has 7 rows,
          Monday first, of 24 hourly counts.
        </p>
        <CodeBlock label="Request" code={analyticsRequest} />
        <CodeBlock label="Response · 200 OK (shortened)" code={analyticsResponse} />
      </>
    ),
  },
  {
    id: "tags-domains",
    title: "Tags and domains",
    content: (
      <p>
        <InlineCode>GET /api/v1/tags</InlineCode> returns your tags as a sorted list of strings.{" "}
        <InlineCode>GET /api/v1/domains</InlineCode> returns <InlineCode>{'{ "items": [...], "limit": 5 }'}</InlineCode>
        . Use the {field("id")} of a verified domain as {field("domain_id")} when you create a link. Each domain also
        shows its {field("root_redirect_url")} and {field("not_found_redirect_url")} (null when off), which you set on
        the Domains page of your dashboard.
      </p>
    ),
  },
  {
    id: "errors",
    title: "Errors",
    content: (
      <>
        <p>Errors use standard HTTP status codes and a JSON body with a {field("detail")} message:</p>
        <CodeBlock label="Response · 409 Conflict" code={errorResponse} />
        <DataTable
          caption="Error status codes"
          columns={["Status", "Meaning"]}
          rows={[
            ["401", "The API key is missing, malformed, wrong or revoked, or this endpoint doesn't take keys."],
            ["403", "The key is read-only and the request changes something, or the account is blocked."],
            ["404", "No link or domain with that id belongs to your account."],
            ["409", "The alias is already taken."],
            [
              "422",
              "A field is missing or invalid, such as an expiration in the past or a date range over 2 years. For field problems, detail is a list with one entry per problem.",
            ],
            ["429", "Too many requests. Wait for the seconds in the Retry-After header."],
            ["503", "The service is briefly unavailable. Try again shortly."],
          ]}
        />
        <CodeBlock label="Response · 422 Unprocessable Content" code={validationResponse} />
      </>
    ),
  },
  {
    id: "rate-limits",
    title: "Rate limits",
    content: (
      <>
        <p>
          Each key can make 60 requests a minute. Every response to a key request has{" "}
          <InlineCode>X-RateLimit-Limit</InlineCode> and <InlineCode>X-RateLimit-Remaining</InlineCode> headers. Over
          the limit you get <InlineCode>429</InlineCode> with a <InlineCode>Retry-After</InlineCode> header giving the
          seconds to wait.
        </p>
        <p>
          Requests with wrong keys are limited separately: after 30 in a minute from one address, they get{" "}
          <InlineCode>429</InlineCode> too. Limits may change.
        </p>
      </>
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
        description="Create and manage short links and read click analytics from your own code."
      />

      <DocLayout navLabel="API documentation sections" sections={sections} />
    </>
  );
}
