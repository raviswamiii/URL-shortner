import { siteConfig } from "@/config/site";
import { ArrowRightIcon } from "@/components/ui/icons";
import { containerClass, eyebrowClass } from "@/components/ui/styles";

const steps = [
  { title: "Add your domain", body: "Enter a domain or subdomain you own, such as go.yourbrand.com." },
  { title: "Add one DNS record", body: "Create the CNAME record we show you at your domain provider." },
  { title: "Shorten on your domain", body: "Once the record is verified, new links can use your domain." },
];

const defaultLink = `${siteConfig.name.toLowerCase()}/launch`;
const brandedLink = "go.yourbrand.com/launch";

export function CustomDomain() {
  return (
    <section aria-labelledby="domain-title" className="py-20 sm:py-24">
      <div className={`${containerClass} grid items-center gap-12 lg:grid-cols-2`}>
        <div>
          <p className={eyebrowClass}>Branded domains</p>
          <h2
            id="domain-title"
            className="mt-4 text-3xl font-bold leading-tight tracking-tight sm:text-[2.6rem]"
          >
            Put your brand in every link
          </h2>
          <p className="mt-4 text-lg leading-relaxed text-muted">
            Short links on your own domain are easier to trust and easier to remember.
          </p>

          <ol className="mt-8 space-y-5">
            {steps.map((step, index) => (
              <li key={step.title} className="flex gap-4">
                <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border-2 border-line bg-surface font-mono text-sm font-medium">
                  {index + 1}
                </span>
                <div>
                  <h3 className="font-bold">{step.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="min-w-0 rounded-2xl border-2 border-line bg-lavender p-6 sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">Default</p>
          <p className="mt-2 truncate rounded-xl border-2 border-line bg-surface px-4 py-3 font-mono text-base">
            {defaultLink}
          </p>

          <div aria-hidden="true" className="my-4 flex justify-center text-muted">
            <ArrowRightIcon className="rotate-90" />
          </div>

          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
            With your domain
          </p>
          <p className="mt-2 truncate rounded-xl border-2 border-line bg-accent px-4 py-3 font-mono text-base font-medium text-accent-contrast">
            {brandedLink}
          </p>

          <div className="mt-6 overflow-hidden rounded-xl border-2 border-line bg-surface text-xs">
            <div className="grid grid-cols-[0.7fr_0.6fr_1.4fr] gap-2 border-b-2 border-line px-4 py-2 font-semibold uppercase tracking-[0.1em] text-muted">
              <span>Type</span>
              <span>Name</span>
              <span>Points to</span>
            </div>
            <div className="grid grid-cols-[0.7fr_0.6fr_1.4fr] gap-2 px-4 py-3 font-mono">
              <span>CNAME</span>
              <span>go</span>
              <span className="text-muted">Shown in your dashboard</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
