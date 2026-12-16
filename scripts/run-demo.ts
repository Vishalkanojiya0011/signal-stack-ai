import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { prisma } from "../src/lib/db";
import { getAIStatus } from "../src/lib/ai/provider";
import { runCompanyInitialResearch } from "../src/lib/engines/research";
import { generateInterviewQuestions, submitInterviewAnswer, synthesizeCompanyProfileFromInterview } from "../src/lib/engines/interview";
import { discoverSignalStackForCompany, reassessSignalStackOnContextChange } from "../src/lib/engines/signalStack";
import { runCrawlAndAnalyze } from "../src/lib/engines/monitoring";
import { processInternalUpload } from "../src/lib/engines/internalAnalysis";
import { generateMondayMorningBrief } from "../src/lib/engines/briefing";
import { runMonthlySignalStackAudit } from "../src/lib/engines/audit";
import { normalizeWebsiteUrl } from "../src/lib/apiUtils";

const DEMO_COMPANIES = [
  {
    name: "MeetUniversity",
    websiteUrl: "https://www.meetuniversity.com",
    sampleAnswers: [
      "Primary business is connecting international students with global universities through counseling, admissions guidance, university fairs, and digital discovery.",
      "Highest-value segments are aspiring undergraduate and postgraduate students from India and South Asia targeting UK, US, Canada, Australia, and European universities, plus partner universities recruiting international cohorts.",
      "Students struggle with fragmented admission requirements, visa policy shifts, scholarship verification, and opaque counselor incentives.",
      "Students choose MeetUniversity for direct university representative access, curated shortlisting, and structured admissions support.",
      "Key competitors include Leverage Edu, IDP Education, ApplyBoard, Shiksha Study Abroad, Yocket, and UpGrad Abroad.",
      "Major shifts include stricter student visa caps in Canada, Australia, and the UK, plus rising interest in Germany and Ireland.",
      "Visa policy changes, currency exchange shocks, or university commission model shifts materially affect conversion.",
      "Over the next 6-12 months we want to expand university partnerships in Europe/UK and increase digital lead-to-enrollment conversion.",
      "Internal CRM lost-deal logs and student counselor call notes show top drop-off reasons.",
      "The brief should help leadership adjust country marketing budgets, counter competitor pricing/offers, and catch visa policy changes early.",
    ],
    internalCsv: `StudentID,TargetCountry,Outcome,Reason,Notes
S101,Canada,Lost,Visa cap uncertainty,"Student switched from Canada to Germany due to study permit cap"
S102,UK,Lost,Dependent visa restriction,"Asked if master's programs allow dependents; moved to Ireland"
S103,Germany,Won,Zero tuition public uni,"Requested faster APS certificate checklist and blocked account guide"
S104,Australia,Lost,Higher GTE financial proof,"Cost sensitivity around proof of funds increase"
S105,UK,Open,Scholarship deadline,"Needs clear comparison of university merit scholarships"`,
  },
  {
    name: "Linear",
    websiteUrl: "https://linear.app",
    sampleAnswers: [
      "B2B SaaS project management, issue tracking, and product roadmapping platform built for software engineering and product teams.",
      "High-velocity startups, Series A-D technology companies, and modern enterprise engineering orgs migrating off Jira.",
      "Engineering teams hate bloated, slow issue trackers that require dedicated Jira administrators.",
      "Speed, keyboard-first UX, opinionated Cycles/Roadmaps workflow, and deep GitHub/GitLab integrations.",
      "Jira (Atlassian), Shortcut, Asana, ClickUp, Height, Plane, and GitHub Projects.",
      "AI coding agents and automated triage/PR workflows are reshaping how software teams track and execute work.",
      "Enterprise procurement requirements, Atlassian bundling, or AI-native dev-tool entrants could shift adoption.",
      "Grow enterprise seat expansion and deepen AI workflow integrations over the next 6-12 months.",
      "Enterprise sales objection logs and customer feature requests around compliance and multi-team reporting.",
      "Help leadership prioritize enterprise vs. AI roadmap investments and monitor competitor AI feature launches.",
    ],
    internalCsv: `Account,Segment,Status,Objection,FeatureRequest
Acc-1,Enterprise,Lost,Lack of FedRAMP / custom audit workflows,Need granular compliance reporting
Acc-2,Mid-Market,Won,Fast migration from Jira,Automated GitHub PR linking
Acc-3,Startup,Won,Clean keyboard UX,AI issue triage and duplicate detection`,
  },
  {
    name: "Stripe",
    websiteUrl: "https://stripe.com",
    sampleAnswers: [
      "Global financial infrastructure platform offering online payments, Billing, Connect marketplaces, Radar fraud prevention, and Treasury.",
      "Internet startups, SaaS platforms, global marketplaces, and enterprise retail/platform businesses.",
      "Cross-border payment failures, complex multi-currency tax/compliance, and high fraud/chargeback overhead.",
      "Developer-first APIs, global payment method coverage, high authorization rates, and unified billing + tax stack.",
      "Adyen, PayPal/Braintree, Checkout.com, Square/Block, Razorpay, and Worldpay.",
      "Real-time payment rails (FedNow, UPI, Pix), stablecoin settlement, AI agentic commerce, and interchange regulation.",
      "Regional payment localization mandates and enterprise pricing compression.",
      "Expand enterprise multi-processor orchestration, adaptive acceptance AI, and global tax/billing adoption.",
      "Enterprise RFP loss reasons and merchant support escalations around payout holds.",
      "Help executive leadership track regulatory shifts, enterprise win/loss pricing, and rival checkout innovations.",
    ],
    internalCsv: `Merchant,Region,Outcome,Objection,ProductRequest
M-01,EU,Lost,Cross-border FX markup too high,Local SEPA instant settlement
M-02,US,Won,Developer onboarding speed,Usage-based billing metering
M-03,IN,Open,Compliance documentation review,Faster merchant KYC turnaround`,
  },
];

async function runDemo() {
  const aiStatus = getAIStatus();
  console.log("AI Status:", aiStatus);
  if (!aiStatus.configured) {
    console.error(
      "\nERROR: GEMINI_API_KEY is not configured in .env. Please add a free Google AI Studio key to .env and re-run `npm run demo`.\n"
    );
    process.exit(1);
  }

  const reportsDir = path.resolve("docs", "reports");
  fs.mkdirSync(reportsDir, { recursive: true });

  for (let idx = 0; idx < DEMO_COMPANIES.length; idx++) {
    const spec = DEMO_COMPANIES[idx];
    console.log(`\n=== [${idx + 1}/3] Setting up ${spec.name} (${spec.websiteUrl}) ===`);
    const { websiteUrl, domain } = normalizeWebsiteUrl(spec.websiteUrl);

    let company = await prisma.company.findFirst({ where: { domain } });
    if (!company) {
      company = await prisma.company.create({
        data: { name: spec.name, websiteUrl, domain },
      });
    }

    console.log("1. Running Initial Research...");
    await runCompanyInitialResearch(company.id);

    console.log("2. Generating 10-question Adaptive Interview...");
    const questions = await generateInterviewQuestions(company.id);
    for (let qIdx = 0; qIdx < Math.min(questions.length, spec.sampleAnswers.length); qIdx++) {
      const q = questions[qIdx];
      if (q.status === "pending") {
        await submitInterviewAnswer({
          companyId: company.id,
          questionId: q.id,
          answerText: spec.sampleAnswers[qIdx],
        });
      }
    }
    await synthesizeCompanyProfileFromInterview(company.id);

    console.log("3. Discovering Signal Stack (Customers, Competitors, Market)...");
    const stackRes = await discoverSignalStackForCompany(company.id);
    console.log("   Stack Result:", stackRes);

    console.log("4. Uploading Internal CSV Intelligence...");
    await processInternalUpload({
      companyId: company.id,
      fileName: `${domain}-crm-export.csv`,
      buffer: Buffer.from(spec.internalCsv, "utf-8"),
      sourceLabel: "CRM & Sales Objections",
    });

    console.log("5. Crawling Approved Sources & Analyzing Developments...");
    const crawlRes = await runCrawlAndAnalyze(company.id, "setup", { maxSources: 22 });
    console.log("   Crawl Result:", crawlRes.crawlRun);

    console.log("6. Generating Monday Morning Brief...");
    const brief = await generateMondayMorningBrief(company.id, "manual");
    const reportPath = path.join(reportsDir, `${domain}-monday-brief.md`);
    fs.writeFileSync(reportPath, brief.markdownOutput, "utf-8");
    console.log(`   Saved report -> ${reportPath}`);

    console.log("7. Running Monthly Signal Stack Audit...");
    await runMonthlySignalStackAudit(company.id, "manual");

    if (spec.name === "MeetUniversity") {
      console.log("8. Running Business Context Change Reassessment (Stress Test)...");
      const companyFresh = await prisma.company.findUniqueOrThrow({ where: { id: company.id } });
      const reassess = await reassessSignalStackOnContextChange({
        companyId: company.id,
        previousContextSummary: companyFresh.profileJson,
        newContextSummary:
          "Strategic pivot: Shifting primary focus from B2C study abroad counseling in Canada/Australia toward B2B SaaS admissions automation for European and UK universities, plus Germany STEM recruitment.",
      });
      console.log(
        `   Deprecated ${reassess.reassessment.sourcesToDeprecate.length} sources, recommended ${reassess.addedRecommendations.length} new sources.`
      );
    }
  }

  console.log("\nAll 3 company demonstrations completed successfully!");
}

runDemo()
  .catch((err) => {
    console.error("Demo failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
