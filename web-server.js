process.env.NODE_ENV ||= 'production';

// src/server.ts
import * as dotenv from "dotenv";
import express from "express";
import compression from "compression";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// src/templates/public-pages.ts
var LAST_UPDATED_ISO = "2026-12-10";
var REPO_URL = "https://github.com/Diegaosx/Kore-Base";
function escapeHtml(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
var PUBLIC_COPY = {
  "pt-BR": {
    locale: "pt-BR",
    ogLocale: "pt_BR",
    canonicalPath: "/",
    title: "Kore Base \u2014 Arquitetura Monorepo Corporativa com RBAC, Multi-LLM, SEO e GEO",
    description: "Funda\xE7\xE3o full-stack corporativa em Monorepo (TypeScript, Express e React 19) separando Site P\xFAblico (SSR/SSG, SEO e GEO), Painel Admin isolado (RBAC) e Core API com JWT revog\xE1vel, PostgreSQL 16+, Redis/BullMQ e Gateway Multi-LLM.",
    heroHeading: "Kore Base",
    heroLead: "Funda\xE7\xE3o full-stack corporativa em Monorepo projetada para escalar desde uma landing page de alta convers\xE3o at\xE9 um grande marketplace, isolando o Frontend P\xFAblico (SEO/GEO), o Painel Administrativo (RBAC) e a Core API.",
    ctaAdminLabel: "Abrir Painel Administrativo",
    ctaDocsLabel: "Documenta\xE7\xE3o de Arquitetura",
    statusOperational: "API Operacional",
    architectureHeading: "Topologia de Workspaces Independentes",
    workspaces: [
      {
        name: "@kore-base/web",
        path: "apps/web",
        summary: "Frontend p\xFAblico SSR/SSG com 0 KB de JS obrigat\xF3rio no cliente, cache ISR revalidado por webhook HMAC-SHA256, JSON-LD, hreflang, sitemap.xml e llms.txt. Substitu\xEDvel por Astro ou Next.js."
      },
      {
        name: "@kore-base/admin",
        path: "apps/admin",
        summary: "Console administrativo SPA em React 19 e Vite 6 com noindex estrito, code-splitting por rota, fontes WOFF2 locais e isolamento total de sess\xE3o (Same-Origin / HttpOnly)."
      },
      {
        name: "@kore-base/api",
        path: "apps/api",
        summary: "Core API em Express + TypeScript com scrypt ass\xEDncrono, JWT HS256 revog\xE1vel (tokenVersion), RBAC, PostgreSQL 16+, Redis/BullMQ opcional, Gateway Multi-LLM e trilha de auditoria LGPD."
      },
      {
        name: "@kore-base/shared",
        path: "packages/shared",
        summary: "Contratos TypeScript e dicion\xE1rios de internacionaliza\xE7\xE3o (pt-BR, es, en) compartilhados ponta a ponta sem duplica\xE7\xE3o entre API, Admin e Site P\xFAblico."
      }
    ],
    pillarsHeading: "Garantias de Seguran\xE7a, Desempenho, SEO e GEO",
    pillars: [
      {
        title: "Isolamento de Blast Radius e Sess\xE3o",
        detail: "O visitante p\xFAblico nunca baixa bundles do painel administrativo. Cookies HttpOnly SameSite=Strict ficam restritos ao dom\xEDnio do console, blindando administradores contra scripts externos."
      },
      {
        title: "Criptografia Ass\xEDncrona e Revoga\xE7\xE3o Instant\xE2nea",
        detail: "Senhas derivadas via crypto.scrypt ass\xEDncrono (limite de 128 caracteres), equaliza\xE7\xE3o de tempo contra enumera\xE7\xE3o e revoga\xE7\xE3o imediata de sess\xF5es via tokenVersion."
      },
      {
        title: "Gateway Multi-LLM Isolado no Backend",
        detail: "Integra\xE7\xE3o nativa com Google Gemini (@google/genai), OpenRouter e Meta Llama protegida por timeouts determin\xEDsticos e sem exposi\xE7\xE3o de chaves no navegador."
      },
      {
        title: "Indexa\xE7\xE3o Nativa para Motores de Busca e IA",
        detail: "HTML sem\xE2ntico entregue no primeiro byte sem depender de JavaScript, acompanhado de JSON-LD (@graph), /docs est\xE1tico, /llms.txt, /llms-full.txt e pol\xEDtica expl\xEDcita para crawlers de IA."
      }
    ],
    faqHeading: "Perguntas Frequentes",
    faqs: [
      {
        question: "O que \xE9 o Kore Base?",
        answer: "Kore Base \xE9 um monorepo corporativo em TypeScript composto por quatro workspaces (@kore-base/api, @kore-base/admin, @kore-base/web e @kore-base/shared) que fornece autentica\xE7\xE3o blindada, RBAC, PostgreSQL 16+, filas opcionais Redis/BullMQ, gateway Multi-LLM e frontend p\xFAblico otimizado para SEO e GEO."
      },
      {
        question: "Por que o frontend p\xFAblico \xE9 separado do painel administrativo?",
        answer: "Separar apps/web de apps/admin elimina vazamento de rotas administrativas no bundle p\xFAblico, isola cookies HttpOnly por origem, permite pol\xEDticas distintas de CSP e WAF e entrega HTML SSR/SSG instant\xE2neo na CDN sem afetar a CPU da API ou dos workers."
      },
      {
        question: "Posso substituir apps/web por Next.js ou Astro para criar um marketplace?",
        answer: "Sim. Basta substituir a pasta apps/web por um projeto Next.js (App Router com SSR/ISR) ou Astro consumindo @kore-base/shared, os endpoints p\xFAblicos da API e o webhook assinado HMAC-SHA256 para revalida\xE7\xE3o sob demanda."
      },
      {
        question: "Quais provedores de LLM e bancos de dados s\xE3o suportados?",
        answer: "O Kore Base utiliza PostgreSQL 16+ como banco relacional padr\xE3o (com store transacional at\xF4mico local para desenvolvimento), Redis e BullMQ opcionais para cache e filas, e suporta Google Gemini, OpenRouter e Meta Llama exclusivamente no servidor."
      }
    ],
    footerNote: "Licen\xE7a Apache-2.0 \xB7 Arquitetura Monorepo Corporativa"
  },
  es: {
    locale: "es",
    ogLocale: "es_ES",
    canonicalPath: "/es",
    title: "Kore Base \u2014 Arquitectura Monorepo Empresarial con RBAC, Multi-LLM, SEO y GEO",
    description: "Fundaci\xF3n full-stack empresarial en Monorepo (TypeScript, Express y React 19) que separa Sitio P\xFAblico (SSR/SSG, SEO y GEO), Panel Admin aislado (RBAC) y Core API con JWT revocable, PostgreSQL 16+, Redis/BullMQ y Gateway Multi-LLM.",
    heroHeading: "Kore Base",
    heroLead: "Fundaci\xF3n full-stack empresarial en Monorepo dise\xF1ada para escalar desde una landing page hasta un marketplace de alto tr\xE1fico, aislando el Frontend P\xFAblico (SEO/GEO), el Panel Administrativo (RBAC) y la Core API.",
    ctaAdminLabel: "Abrir Panel Administrativo",
    ctaDocsLabel: "Documentaci\xF3n de Arquitectura",
    statusOperational: "API Operativa",
    architectureHeading: "Topolog\xEDa de Workspaces Independientes",
    workspaces: [
      {
        name: "@kore-base/web",
        path: "apps/web",
        summary: "Frontend p\xFAblico SSR/SSG con 0 KB de JS obligatorio en cliente, cach\xE9 ISR revalidada por webhook HMAC-SHA256, JSON-LD, hreflang, sitemap.xml y llms.txt."
      },
      {
        name: "@kore-base/admin",
        path: "apps/admin",
        summary: "Consola administrativa SPA en React 19 y Vite 6 con noindex estricto, code-splitting por ruta, fuentes WOFF2 locales y aislamiento de sesi\xF3n."
      },
      {
        name: "@kore-base/api",
        path: "apps/api",
        summary: "Core API en Express + TypeScript con scrypt as\xEDncrono, JWT HS256 revocable (tokenVersion), RBAC, PostgreSQL 16+, Redis/BullMQ opcional y Gateway Multi-LLM."
      },
      {
        name: "@kore-base/shared",
        path: "packages/shared",
        summary: "Contratos TypeScript e internacionalizaci\xF3n (pt-BR, es, en) compartidos entre API, Admin y Sitio P\xFAblico."
      }
    ],
    pillarsHeading: "Garant\xEDas de Seguridad, Rendimiento, SEO y GEO",
    pillars: [
      {
        title: "Aislamiento de Superficie de Ataque",
        detail: "El sitio p\xFAblico nunca descarga c\xF3digo del panel administrativo y las cookies HttpOnly SameSite=Strict permanecen aisladas en el dominio de administraci\xF3n."
      },
      {
        title: "Criptograf\xEDa As\xEDncrona y Revocaci\xF3n Inmediata",
        detail: "Contrase\xF1as con crypto.scrypt as\xEDncrono, tiempos igualados contra enumeraci\xF3n y revocaci\xF3n instant\xE1nea de tokens mediante tokenVersion."
      },
      {
        title: "Gateway Multi-LLM en Servidor",
        detail: "Integraci\xF3n nativa con Google Gemini, OpenRouter y Meta Llama con timeouts estrictos y cero exposici\xF3n de claves en el navegador."
      },
      {
        title: "Indexaci\xF3n Nativa para Buscadores e IA",
        detail: "HTML sem\xE1ntico en el primer byte con JSON-LD (@graph), /docs est\xE1tico, /llms.txt, /llms-full.txt y reglas expl\xEDcitas para bots de IA."
      }
    ],
    faqHeading: "Preguntas Frecuentes",
    faqs: [
      {
        question: "\xBFQu\xE9 es Kore Base?",
        answer: "Kore Base es un monorepo empresarial en TypeScript dividido en @kore-base/api, @kore-base/admin, @kore-base/web y @kore-base/shared para construir plataformas seguras con RBAC, PostgreSQL 16+, colas BullMQ y Multi-LLM."
      },
      {
        question: "\xBFPor qu\xE9 separar el frontend p\xFAblico del panel administrativo?",
        answer: "Permite aplicar pol\xEDticas de seguridad estrictas (CSP, WAF, cookies aisladas y noindex) al panel admin mientras el sitio p\xFAblico escala en CDN con SSR/SSG para m\xE1ximo SEO y GEO."
      },
      {
        question: "\xBFPuedo reemplazar apps/web por Next.js o Astro?",
        answer: "S\xED. apps/web es un m\xF3dulo desacoplado que puede sustituirse por Next.js o Astro consumiendo @kore-base/shared y los webhooks HMAC-SHA256 de revalidaci\xF3n."
      },
      {
        question: "\xBFQu\xE9 motores de IA y bases de datos soporta?",
        answer: "Soporta PostgreSQL 16+, Redis + BullMQ opcionales, y ejecuci\xF3n en servidor para Google Gemini, OpenRouter y Meta Llama."
      }
    ],
    footerNote: "Licencia Apache-2.0 \xB7 Arquitectura Monorepo Empresarial"
  },
  en: {
    locale: "en",
    ogLocale: "en_US",
    canonicalPath: "/en",
    title: "Kore Base \u2014 Enterprise Monorepo Foundation with RBAC, Multi-LLM, SEO & GEO",
    description: "Enterprise full-stack TypeScript monorepo separating the Public Web (SSR/SSG, SEO & GEO), isolated Admin Console (RBAC SPA), and Core API with revocable HS256 JWTs, PostgreSQL 16+, optional Redis/BullMQ, and Multi-LLM Gateway.",
    heroHeading: "Kore Base",
    heroLead: "Enterprise full-stack monorepo engineered to scale from a high-converting landing page to a high-volume marketplace by isolating the Public Web (SEO/GEO), Admin Console (RBAC), and Core API.",
    ctaAdminLabel: "Open Admin Console",
    ctaDocsLabel: "Architecture Documentation",
    statusOperational: "API Operational",
    architectureHeading: "Decoupled Workspace Topology",
    workspaces: [
      {
        name: "@kore-base/web",
        path: "apps/web",
        summary: "SSR/SSG public frontend shipping 0 KB mandatory client JS, HMAC-SHA256 webhook ISR cache revalidation, JSON-LD, hreflang, sitemap.xml, and llms.txt. Drop-in replaceable by Astro or Next.js."
      },
      {
        name: "@kore-base/admin",
        path: "apps/admin",
        summary: "Isolated React 19 + Vite 6 Admin SPA enforcing strict noindex, route-level code splitting, self-hosted WOFF2 fonts, and Same-Origin HttpOnly sessions."
      },
      {
        name: "@kore-base/api",
        path: "apps/api",
        summary: "Express + TypeScript Core API featuring async scrypt, revocable HS256 JWTs (tokenVersion), RBAC, PostgreSQL 16+, optional Redis/BullMQ, Multi-LLM Gateway, and LGPD-aware audit trails."
      },
      {
        name: "@kore-base/shared",
        path: "packages/shared",
        summary: "End-to-end TypeScript contracts and i18n dictionaries (pt-BR, es, en) shared across API, Admin, and Public Web."
      }
    ],
    pillarsHeading: "Security, Performance, SEO & GEO Guarantees",
    pillars: [
      {
        title: "Blast-Radius & Cookie Isolation",
        detail: "Public visitors never download admin routes or bundles. HttpOnly SameSite=Strict cookies remain bound to the admin origin, protecting privileged sessions from storefront scripts."
      },
      {
        title: "Non-Blocking Crypto & Instant Revocation",
        detail: "Async crypto.scrypt password hashing (128-char DoS cap), dummy-hash timing equalization, and immediate session revocation via tokenVersion."
      },
      {
        title: "Server-Side Multi-LLM Gateway",
        detail: "Unified backend adapter for Google Gemini (@google/genai), OpenRouter, and Meta Llama with strict AbortSignal timeouts and zero browser key leakage."
      },
      {
        title: "First-Byte Search & AI Crawlability",
        detail: "Pure semantic HTML delivered on first byte alongside @graph JSON-LD, static /docs reference, /llms.txt, /llms-full.txt, and explicit AI crawler directives."
      }
    ],
    faqHeading: "Frequently Asked Questions",
    faqs: [
      {
        question: "What is Kore Base?",
        answer: "Kore Base is an enterprise TypeScript monorepo (@kore-base/api, @kore-base/admin, @kore-base/web, and @kore-base/shared) combining hardened authentication, RBAC, PostgreSQL 16+, optional Redis/BullMQ queues, a server-side Multi-LLM gateway, and an SEO/GEO-ready public web layer."
      },
      {
        question: "Why separate the public website from the admin console?",
        answer: "Decoupling apps/web from apps/admin keeps administrative code out of public bundles, isolates HttpOnly cookies and CSP/WAF rules per origin, and lets the public site scale independently on Edge/CDN with SSR/SSG."
      },
      {
        question: "Can I replace apps/web with Next.js or Astro for a marketplace?",
        answer: "Yes. apps/web is modular by design: replace it with Next.js (SSR/ISR) or Astro while importing @kore-base/shared types and receiving HMAC-SHA256 cache-revalidation webhooks from @kore-base/api."
      },
      {
        question: "Which databases, queues, and LLMs are supported?",
        answer: "Kore Base targets PostgreSQL 16+ (with an atomic local development store), optional Redis + BullMQ workers, and server-side Google Gemini, OpenRouter, and Meta Llama inference."
      }
    ],
    footerNote: "Apache-2.0 License \xB7 Enterprise Monorepo Foundation"
  }
};
var AI_CRAWLER_AGENTS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "Google-Extended",
  "ClaudeBot",
  "anthropic-ai",
  "PerplexityBot",
  "CCBot",
  "Applebot-Extended"
];
function buildPublicJsonLd(copy, publicWebUrl) {
  const canonicalUrl = `${publicWebUrl}${copy.canonicalPath === "/" ? "/" : copy.canonicalPath}`;
  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${publicWebUrl}/#organization`,
        name: "Kore Base",
        url: `${publicWebUrl}/`,
        logo: {
          "@type": "ImageObject",
          url: `${publicWebUrl}/icon-512.png`,
          width: 512,
          height: 512
        },
        sameAs: [REPO_URL]
      },
      {
        "@type": "WebSite",
        "@id": `${publicWebUrl}/#website`,
        url: `${publicWebUrl}/`,
        name: "Kore Base",
        publisher: { "@id": `${publicWebUrl}/#organization` },
        inLanguage: ["pt-BR", "es", "en"]
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${publicWebUrl}/#software`,
        name: "Kore Base",
        applicationCategory: "DeveloperApplication",
        operatingSystem: "Cross-platform (Node.js 20+, Linux, Windows, macOS, Docker)",
        url: canonicalUrl,
        image: `${publicWebUrl}/og-image.jpg`,
        author: { "@id": `${publicWebUrl}/#organization` },
        license: "https://www.apache.org/licenses/LICENSE-2.0",
        softwareVersion: "2.2.0",
        dateModified: LAST_UPDATED_ISO,
        inLanguage: copy.locale,
        description: copy.description,
        featureList: [
          "Modular Monorepo (@kore-base/api, @kore-base/admin, @kore-base/web, @kore-base/shared)",
          "RBAC (Administrator and Client roles) with isolated Admin SPA",
          "Revocable HS256 JWT (tokenVersion) + HttpOnly SameSite=Strict cookies",
          "Async scrypt password hashing with anti-enumeration timing equalization",
          "Server-side Multi-LLM Gateway (Google Gemini, OpenRouter, Meta Llama)",
          "PostgreSQL 16+ DDL & optional Redis + BullMQ worker queues",
          "Raw-body HMAC-SHA256 webhooks with ReplayGuard & on-demand ISR cache revalidation"
        ]
      },
      {
        "@type": "FAQPage",
        "@id": `${canonicalUrl}#faq`,
        inLanguage: copy.locale,
        mainEntity: copy.faqs.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: item.answer
          }
        }))
      }
    ]
  };
  return JSON.stringify(graph).replace(/</g, "\\u003c");
}
function renderPublicLandingHtml(params) {
  const copy = PUBLIC_COPY[params.locale];
  const webUrl = params.publicWebUrl.replace(/\/+$/, "");
  const adminUrl = params.adminConsoleUrl.replace(/\/+$/, "");
  const canonicalUrl = `${webUrl}${copy.canonicalPath === "/" ? "/" : copy.canonicalPath}`;
  const ogImageUrl = `${webUrl}/og-image.jpg`;
  const jsonLd = buildPublicJsonLd(copy, webUrl);
  const versionLabel = params.apiStatus?.version ? `v${params.apiStatus.version}` : "v2.2.0";
  const isMaintenance = params.apiStatus?.status === "maintenance";
  const dynamicHeadline = params.apiStatus?.headlines?.[params.locale]?.trim();
  const effectiveHeroHeading = dynamicHeadline || copy.heroHeading;
  const announcementText = params.apiStatus?.announcementBanner?.trim() || "";
  const supportEmail = params.apiStatus?.supportEmail?.trim() || "";
  const workspaceCards = copy.workspaces.map(
    (ws) => `
        <article class="card">
          <div class="card-head">
            <h3 class="card-title">${escapeHtml(ws.name)}</h3>
            <code class="badge">${escapeHtml(ws.path)}</code>
          </div>
          <p class="card-text">${escapeHtml(ws.summary)}</p>
        </article>`
  ).join("");
  const pillarCards = copy.pillars.map(
    (p) => `
        <article class="card">
          <h3 class="card-title">${escapeHtml(p.title)}</h3>
          <p class="card-text">${escapeHtml(p.detail)}</p>
        </article>`
  ).join("");
  const faqRows = copy.faqs.map(
    (f) => `
        <div class="faq-item">
          <h3 class="faq-q">${escapeHtml(f.question)}</h3>
          <p class="faq-a">${escapeHtml(f.answer)}</p>
        </div>`
  ).join("");
  return `<!doctype html>
<html lang="${copy.locale}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#0f172a" />
    <title>${escapeHtml(copy.title)}</title>
    <meta name="description" content="${escapeHtml(copy.description)}" />
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
    <link rel="alternate" hreflang="pt-BR" href="${escapeHtml(`${webUrl}/`)}" />
    <link rel="alternate" hreflang="es" href="${escapeHtml(`${webUrl}/es`)}" />
    <link rel="alternate" hreflang="en" href="${escapeHtml(`${webUrl}/en`)}" />
    <link rel="alternate" hreflang="x-default" href="${escapeHtml(`${webUrl}/`)}" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Kore Base" />
    <meta property="og:locale" content="${copy.ogLocale}" />
    <meta property="og:locale:alternate" content="pt_BR" />
    <meta property="og:locale:alternate" content="es_ES" />
    <meta property="og:locale:alternate" content="en_US" />
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
    <meta property="og:title" content="${escapeHtml(copy.title)}" />
    <meta property="og:description" content="${escapeHtml(copy.description)}" />
    <meta property="og:image" content="${escapeHtml(ogImageUrl)}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="Kore Base \u2014 Enterprise Monorepo Foundation" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(copy.title)}" />
    <meta name="twitter:description" content="${escapeHtml(copy.description)}" />
    <meta name="twitter:image" content="${escapeHtml(ogImageUrl)}" />
    <script type="application/ld+json">${jsonLd}</script>
    <style>
      *,*::before,*::after{box-sizing:border-box}
      body{margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f8fafc;color:#0f172a;line-height:1.6;-webkit-font-smoothing:antialiased}
      .container{max-width:1040px;margin:0 auto;padding:0 24px}
      .topbar{border-bottom:1px solid #e2e8f0;background:#fff}
      .topbar-inner{display:flex;align-items:center;justify-content:space-between;padding:16px 0;gap:16px;flex-wrap:wrap}
      .brand{display:flex;align-items:center;gap:10px;text-decoration:none;color:#0f172a;font-weight:700;font-size:1rem}
      .brand-mark{width:28px;height:28px;border-radius:7px;background:#0f172a;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-family:ui-monospace,monospace;font-size:0.8rem}
      .mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-variant-numeric:tabular-nums}
      .nav{display:flex;align-items:center;gap:14px;flex-wrap:wrap;font-size:0.84rem}
      .nav a{color:#475569;text-decoration:none;font-weight:500}
      .nav a:hover,.nav a.active{color:#0f172a;text-decoration:underline;text-underline-offset:4px}
      .status-pill{display:inline-flex;align-items:center;gap:6px;background:#f1f5f9;border:1px solid #cbd5e1;padding:4px 10px;border-radius:999px;font-size:0.75rem;color:#0f172a}
      .dot{width:7px;height:7px;border-radius:50%;background:#0f172a}
      .announce{background:#0f172a;color:#f8fafc;font-size:0.82rem;padding:9px 16px;text-align:center;font-weight:500}
      .announce-warn{background:#7c2d12;color:#ffedd5}
      .hero{padding:64px 0 48px;border-bottom:1px solid #e2e8f0}
      h1{font-size:clamp(2.1rem,4vw,3rem);line-height:1.12;letter-spacing:-0.03em;margin:0 0 16px}
      .lead{font-size:1.08rem;color:#334155;max-width:780px;margin:0 0 28px}
      .actions{display:flex;gap:12px;flex-wrap:wrap}
      .btn-primary{background:#0f172a;color:#fff;text-decoration:none;padding:11px 20px;border-radius:7px;font-size:0.9rem;font-weight:600}
      .btn-primary:hover{background:#1e293b}
      .btn-secondary{background:#fff;color:#0f172a;border:1px solid #cbd5e1;text-decoration:none;padding:11px 20px;border-radius:7px;font-size:0.9rem;font-weight:600}
      .btn-secondary:hover{background:#f1f5f9}
      section{padding:44px 0;border-bottom:1px solid #e2e8f0}
      h2{font-size:1.35rem;letter-spacing:-0.015em;margin:0 0 20px}
      .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:16px}
      .card{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:20px}
      .card-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
      .card-title{margin:0 0 8px;font-size:0.98rem;font-weight:700;color:#0f172a}
      .card-head .card-title{margin:0}
      .badge{font-family:ui-monospace,monospace;font-size:0.75rem;background:#f1f5f9;color:#334155;padding:2px 8px;border-radius:5px}
      .card-text{margin:0;font-size:0.88rem;color:#475569;line-height:1.55}
      .faq-list{display:grid;gap:16px}
      .faq-item{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:18px 20px}
      .faq-q{margin:0 0 6px;font-size:0.96rem;font-weight:700}
      .faq-a{margin:0;font-size:0.88rem;color:#475569}
      footer{padding:28px 0 44px;font-size:0.82rem;color:#64748b;display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap}
      footer a{color:#334155;text-decoration:underline;text-underline-offset:3px;margin-left:12px}
    </style>
  </head>
  <body>
    ${isMaintenance ? `<div class="announce announce-warn" role="status">Maintenance mode active \u2014 public services are temporarily restricted.</div>` : announcementText ? `<div class="announce" role="status">${escapeHtml(announcementText)}</div>` : ""}
    <header class="topbar">
      <div class="container topbar-inner">
        <a href="${copy.canonicalPath}" class="brand">
          <span class="brand-mark">K</span>
          <span>Kore Base</span>
          <span class="badge mono">${escapeHtml(versionLabel)}</span>
        </a>
        <nav class="nav" aria-label="Primary">
          <span class="status-pill mono"><span class="dot"></span>${escapeHtml(isMaintenance ? "Maintenance" : copy.statusOperational)}</span>
          <a href="/" class="${copy.locale === "pt-BR" ? "active" : ""}">PT-BR</a>
          <a href="/es" class="${copy.locale === "es" ? "active" : ""}">ES</a>
          <a href="/en" class="${copy.locale === "en" ? "active" : ""}">EN</a>
          <a href="/docs">Docs</a>
          <a href="/llms.txt">llms.txt</a>
        </nav>
      </div>
    </header>

    <main class="container">
      <section class="hero">
        <h1>${escapeHtml(effectiveHeroHeading)}</h1>
        <p class="lead">${escapeHtml(copy.heroLead)}</p>
        <div class="actions">
          <a class="btn-primary" href="${escapeHtml(adminUrl)}">${escapeHtml(copy.ctaAdminLabel)}</a>
          <a class="btn-secondary" href="/docs">${escapeHtml(copy.ctaDocsLabel)}</a>
        </div>
      </section>

      <section>
        <h2>${escapeHtml(copy.architectureHeading)}</h2>
        <div class="grid">${workspaceCards}
        </div>
      </section>

      <section>
        <h2>${escapeHtml(copy.pillarsHeading)}</h2>
        <div class="grid">${pillarCards}
        </div>
      </section>

      <section>
        <h2>${escapeHtml(copy.faqHeading)}</h2>
        <div class="faq-list">${faqRows}
        </div>
      </section>
    </main>

    <footer class="container">
      <span>Kore Base \xB7 ${escapeHtml(copy.footerNote)}${supportEmail ? ` \xB7 ${escapeHtml(supportEmail)}` : ""}</span>
      <div>
        <a href="/docs">/docs</a>
        <a href="/sitemap.xml">/sitemap.xml</a>
        <a href="/robots.txt">/robots.txt</a>
        <a href="/llms-full.txt">/llms-full.txt</a>
        <a href="${REPO_URL}">GitHub</a>
      </div>
    </footer>
  </body>
</html>`;
}
function renderPublicDocsHtml(publicWebUrl, adminConsoleUrl) {
  const webUrl = publicWebUrl.replace(/\/+$/, "");
  const adminUrl = adminConsoleUrl.replace(/\/+$/, "");
  const canonicalUrl = `${webUrl}/docs`;
  const articleLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "TechArticle",
    headline: "Kore Base Monorepo \u2014 Documenta\xE7\xE3o T\xE9cnica de Seguran\xE7a, Desempenho, SEO e GEO",
    description: "Refer\xEAncia t\xE9cnica completa do Monorepo Kore Base (@kore-base/api, @kore-base/admin, @kore-base/web, @kore-base/shared): isolamento de seguran\xE7a, JWT HS256 revog\xE1vel, scrypt ass\xEDncrono, PostgreSQL 16+, Redis/BullMQ e Multi-LLM.",
    datePublished: "2026-12-01",
    dateModified: LAST_UPDATED_ISO,
    inLanguage: "pt-BR",
    author: { "@type": "Organization", name: "Kore Base", url: `${webUrl}/` },
    publisher: { "@type": "Organization", name: "Kore Base", url: `${webUrl}/` },
    mainEntityOfPage: canonicalUrl
  }).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#0f172a" />
    <title>Documenta\xE7\xE3o T\xE9cnica e Monorepo \u2014 Kore Base</title>
    <meta name="description" content="Especifica\xE7\xE3o t\xE9cnica completa da arquitetura Monorepo Kore Base: isolamento entre Site P\xFAblico, Painel Admin e Core API, seguran\xE7a, RBAC, PostgreSQL 16+, BullMQ, SEO e GEO." />
    <meta name="robots" content="index, follow" />
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <meta property="og:type" content="article" />
    <meta property="og:site_name" content="Kore Base" />
    <meta property="og:title" content="Documenta\xE7\xE3o T\xE9cnica e Monorepo \u2014 Kore Base" />
    <meta property="og:description" content="Especifica\xE7\xE3o t\xE9cnica do Monorepo Kore Base: seguran\xE7a, desempenho, SEO, GEO e workspaces." />
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
    <meta property="og:image" content="${escapeHtml(`${webUrl}/og-image.jpg`)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <script type="application/ld+json">${articleLd}</script>
    <style>
      *,*::before,*::after{box-sizing:border-box}
      body{margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f8fafc;color:#0f172a;line-height:1.65}
      .wrap{max-width:900px;margin:0 auto;padding:44px 24px 72px}
      header{border-bottom:1px solid #e2e8f0;padding-bottom:24px;margin-bottom:32px}
      h1{font-size:2rem;line-height:1.2;margin:0 0 12px;letter-spacing:-0.02em}
      h2{font-size:1.25rem;margin:36px 0 12px;letter-spacing:-0.01em}
      p,li{color:#334155;font-size:0.96rem}
      code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;background:#e2e8f0;padding:2px 6px;border-radius:4px;font-size:0.86em;color:#0f172a;font-variant-numeric:tabular-nums}
      table{width:100%;border-collapse:collapse;margin:16px 0;background:#fff;border:1px solid #e2e8f0;font-size:0.89rem}
      th,td{text-align:left;padding:10px 12px;border-bottom:1px solid #e2e8f0}
      th{background:#f1f5f9;font-weight:600;color:#0f172a}
      .meta{font-size:0.82rem;color:#64748b;display:flex;gap:16px;flex-wrap:wrap;margin-top:12px}
      .nav{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-bottom:24px}
      .btn{display:inline-block;background:#0f172a;color:#fff;text-decoration:none;padding:8px 14px;border-radius:6px;font-size:0.85rem;font-weight:500}
      .links a{color:#0f172a;font-size:0.85rem;margin-right:14px}
    </style>
  </head>
  <body>
    <div class="wrap">
      <nav class="nav" aria-label="Documenta\xE7\xE3o">
        <div class="links">
          <a href="/">In\xEDcio (PT-BR)</a>
          <a href="/es">Espa\xF1ol</a>
          <a href="/en">English</a>
          <a href="/llms.txt">llms.txt</a>
          <a href="/llms-full.txt">llms-full.txt</a>
        </div>
        <a class="btn" href="${escapeHtml(adminUrl)}">Painel Admin</a>
      </nav>

      <article>
        <header>
          <h1>Kore Base \u2014 Arquitetura Monorepo, Seguran\xE7a, SEO e GEO</h1>
          <p>O Kore Base organiza projetos corporativos em quatro workspaces NPM desacoplados (<code>@kore-base/api</code>, <code>@kore-base/admin</code>, <code>@kore-base/web</code> e <code>@kore-base/shared</code>), permitindo escalar o site p\xFAblico desde uma landing page est\xE1tica at\xE9 um marketplace SSR/ISR sem expor a superf\xEDcie administrativa.</p>
          <div class="meta">
            <span>Reposit\xF3rio: <a href="${REPO_URL}">Diegaosx/Kore-Base</a></span>
            <span>Vers\xE3o: <code>2.2.0</code></span>
            <span>Atualizado em: <time datetime="${LAST_UPDATED_ISO}">${LAST_UPDATED_ISO}</time></span>
            <span>Licen\xE7a: Apache-2.0</span>
          </div>
        </header>

        <section>
          <h2>1. Separa\xE7\xE3o de Camadas e Workspaces</h2>
          <table>
            <thead>
              <tr>
                <th>Workspace</th>
                <th>Dom\xEDnio t\xEDpico</th>
                <th>Indexa\xE7\xE3o</th>
                <th>Responsabilidade</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><code>apps/web</code></td>
                <td><code>www.dominio.com</code></td>
                <td><code>index, follow</code></td>
                <td>Vitrine p\xFAblica SSR/SSG, JSON-LD, hreflang, sitemap, llms.txt e cache ISR com webhook HMAC.</td>
              </tr>
              <tr>
                <td><code>apps/admin</code></td>
                <td><code>admin.dominio.com</code></td>
                <td><code>noindex, nofollow</code></td>
                <td>Console SPA React 19 + Vite 6 com code-splitting, RBAC visual e fontes WOFF2 locais.</td>
              </tr>
              <tr>
                <td><code>apps/api</code></td>
                <td><code>api.dominio.com</code></td>
                <td><code>noindex, nofollow</code></td>
                <td>Autentica\xE7\xE3o JWT HS256 + scrypt, RBAC, PostgreSQL 16+, BullMQ/Redis, Multi-LLM e auditoria.</td>
              </tr>
              <tr>
                <td><code>packages/shared</code></td>
                <td>Interno (build-time)</td>
                <td>N/A</td>
                <td>Tipagens TypeScript e dicion\xE1rios i18n compartilhados entre os tr\xEAs aplicativos.</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section>
          <h2>2. Controles Cr\xEDticos de Seguran\xE7a</h2>
          <ul>
            <li><strong>Sess\xF5es Revog\xE1veis e Isoladas:</strong> JWT <code>HS256</code> com claim <code>tv</code> (<code>tokenVersion</code>) combinado com cookie <code>HttpOnly; SameSite=Strict; Secure</code> restrito \xE0 origem administrativa.</li>
            <li><strong>Hashing Ass\xEDncrono e Anti-Enumera\xE7\xE3o:</strong> <code>crypto.scrypt</code> ass\xEDncrono (N=16384, r=8, p=1), limite de 128 caracteres, compara\xE7\xE3o em tempo constante e hash dummy para contas inexistentes.</li>
            <li><strong>Cabe\xE7alhos e CORS:</strong> <code>Content-Security-Policy</code> estrita (<code>script-src 'none'</code> no site p\xFAblico e <code>script-src 'self'</code> no admin), <code>HSTS</code>, <code>COOP/CORP</code>, <code>Permissions-Policy</code> e allowlist de origens.</li>
            <li><strong>Webhooks e Uploads:</strong> Verifica\xE7\xE3o <code>HMAC-SHA256</code> sobre <code>rawBody</code> com janela de 300s e guarda anti-replay, al\xE9m de checagem obrigat\xF3ria de magic bytes em arquivos.</li>
          </ul>
        </section>

        <section>
          <h2>3. Desempenho, SEO e GEO</h2>
          <ul>
            <li><strong>Zero JS Obrigat\xF3rio na Vitrine:</strong> <code>apps/web</code> entrega HTML5 completo no primeiro byte com cache em mem\xF3ria e revalida\xE7\xE3o instant\xE2nea via <code>POST /webhooks/revalidate</code>.</li>
            <li><strong>Code-Splitting e Persist\xEAncia At\xF4mica:</strong> <code>apps/admin</code> divide rotas com <code>React.lazy</code> (~11 kB gzip inicial) e <code>apps/api</code> grava estado local com escrita at\xF4mica e debounce.</li>
            <li><strong>Pronto para Motores Generativos:</strong> Publica\xE7\xE3o nativa de <code>/llms.txt</code>, <code>/llms-full.txt</code>, <code>FAQPage</code>, <code>SoftwareApplication</code>, <code>TechArticle</code> e controle expl\xEDcito de bots via <code>AI_CRAWLERS_POLICY</code>.</li>
          </ul>
        </section>
      </article>
    </div>
  </body>
</html>`;
}
function renderPublicRobotsTxt(publicWebUrl, aiPolicy) {
  const webUrl = publicWebUrl.replace(/\/+$/, "");
  const lines = [
    "# Kore Base Public Web \u2014 Search & Generative Engine Policy",
    "User-agent: *",
    "Allow: /",
    "Allow: /es",
    "Allow: /en",
    "Allow: /docs",
    "Allow: /llms.txt",
    "Allow: /llms-full.txt",
    "Disallow: /webhooks/",
    ""
  ];
  for (const bot of AI_CRAWLER_AGENTS) {
    lines.push(`User-agent: ${bot}`);
    if (aiPolicy === "allow") {
      lines.push("Allow: /");
      lines.push("Allow: /docs");
      lines.push("Allow: /llms.txt");
      lines.push("Allow: /llms-full.txt");
      lines.push("Disallow: /webhooks/");
    } else {
      lines.push("Disallow: /");
    }
    lines.push("");
  }
  lines.push(`Sitemap: ${webUrl}/sitemap.xml`);
  return lines.join("\n") + "\n";
}
function renderPublicSitemapXml(publicWebUrl) {
  const webUrl = publicWebUrl.replace(/\/+$/, "");
  const entries = [
    { loc: `${webUrl}/`, priority: "1.0", changefreq: "weekly", localized: true },
    { loc: `${webUrl}/es`, priority: "0.9", changefreq: "weekly", localized: true },
    { loc: `${webUrl}/en`, priority: "0.9", changefreq: "weekly", localized: true },
    { loc: `${webUrl}/docs`, priority: "0.9", changefreq: "weekly", localized: false }
  ];
  const alternates = [
    `    <xhtml:link rel="alternate" hreflang="pt-BR" href="${escapeHtml(`${webUrl}/`)}" />`,
    `    <xhtml:link rel="alternate" hreflang="es" href="${escapeHtml(`${webUrl}/es`)}" />`,
    `    <xhtml:link rel="alternate" hreflang="en" href="${escapeHtml(`${webUrl}/en`)}" />`,
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeHtml(`${webUrl}/`)}" />`
  ].join("\n");
  const nodes = entries.map(
    (e) => `  <url>
    <loc>${escapeHtml(e.loc)}</loc>
    <lastmod>${LAST_UPDATED_ISO}</lastmod>
    <changefreq>${e.changefreq}</changefreq>
    <priority>${e.priority}</priority>
` + (e.localized ? `${alternates}
` : "") + `  </url>`
  ).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${nodes}
</urlset>
`;
}
function renderPublicLlmsTxt(publicWebUrl) {
  const webUrl = publicWebUrl.replace(/\/+$/, "");
  return `# Kore Base

> Kore Base is an open-source enterprise TypeScript monorepo (@kore-base/api, @kore-base/admin, @kore-base/web, and @kore-base/shared). It separates the public SEO/GEO web experience from the non-indexed RBAC Admin Console and the hardened Express/PostgreSQL/BullMQ/Multi-LLM Core API.

## Canonical Facts

- Entity Name: Kore Base
- Version: 2.2.0 (${LAST_UPDATED_ISO})
- Architecture: Modular NPM Workspaces Monorepo (\`apps/web\`, \`apps/admin\`, \`apps/api\`, \`packages/shared\`)
- License: Apache-2.0
- Repository: ${REPO_URL}
- Stack: Node.js 20+, TypeScript, Express 4, React 19, Vite 6, Tailwind CSS 4, PostgreSQL 16+, optional Redis & BullMQ
- Server-Side LLM Providers: Google Gemini (\`@google/genai\`), OpenRouter, Meta Llama

## Key Public URLs

- [Home (pt-BR)](${webUrl}/): Public architecture overview and FAQ in Portuguese.
- [Home (Espa\xF1ol)](${webUrl}/es): Public architecture overview in Spanish.
- [Home (English)](${webUrl}/en): Public architecture overview in English.
- [Technical Documentation](${webUrl}/docs): Static zero-JS HTML specification of workspaces, security controls, RBAC, and SEO/GEO.
- [Complete LLM Context](${webUrl}/llms-full.txt): Full technical reference for AI assistants and RAG pipelines.
`;
}
function renderPublicLlmsFullTxt(publicWebUrl) {
  const webUrl = publicWebUrl.replace(/\/+$/, "");
  return `# Kore Base Monorepo \u2014 Full Technical Reference (llms-full.txt)

Last updated: ${LAST_UPDATED_ISO}
Version: 2.2.0
Canonical Public URL: ${webUrl}/
Documentation URL: ${webUrl}/docs
Repository: ${REPO_URL}
License: Apache-2.0

## 1. Monorepo Workspace Topology

1. \`packages/shared\` (\`@kore-base/shared\`): Shared TypeScript domain models (\`User\`, \`UserRole\`, \`AuditLog\`, \`InfrastructureStatus\`, \`PublicPlatformStatus\`) and tri-lingual i18n dictionaries (\`pt-BR\`, \`es\`, \`en\`).
2. \`apps/api\` (\`@kore-base/api\`): Hardened Express Core API. Owns scrypt password hashing, HS256 JWT issuance/revocation (\`tokenVersion\`), RBAC enforcement, PostgreSQL 16+ persistence, optional Redis/BullMQ queues, server-side Multi-LLM inference (Google Gemini, OpenRouter, Meta Llama), Resend/SMTP password recovery, and signed HMAC-SHA256 cache-revalidation webhooks.
3. \`apps/admin\` (\`@kore-base/admin\`): Isolated React 19 + Vite 6 Admin Console SPA. Strictly marked \`noindex, nofollow, noarchive\`, route-split via \`React.lazy\`, self-hosted WOFF2 fonts, and connected via same-origin \`/api\` proxy.
4. \`apps/web\` (\`@kore-base/web\`): Pluggable Public Web layer (SSR/ISR server + static SSG export). Ships 0 KB mandatory client JS, strict \`script-src 'none'\` CSP, localized \`hreflang\` routes (\`/\`, \`/es\`, \`/en\`), \`@graph\` JSON-LD, \`/docs\`, \`/robots.txt\`, \`/sitemap.xml\`, and \`POST /webhooks/revalidate\` for instant HMAC-authenticated cache invalidation. Can be replaced by Astro or Next.js for complex storefronts or marketplaces.

## 2. Security Controls Summary

- Mandatory 32+ char production secrets (\`JWT_SECRET\`, \`WEBHOOK_SECRET\`); fail-fast startup validation.
- Async \`crypto.scrypt\` (N=16384, r=8, p=1, 128-char cap) + \`crypto.timingSafeEqual\` + dummy-hash anti-enumeration.
- \`tokenVersion\` claim in JWT + \`HttpOnly; SameSite=Strict; Secure\` cookie + \`POST /api/auth/logout\`.
- Memory-bounded sliding-window rate limiting per IP and per account identity + configurable \`TRUST_PROXY\`.
- Last-active-admin lockout guard on user demotion, suspension, and deletion.
- Raw-body \`HMAC-SHA256\` webhook signature verification + 300s replay window + \`ReplayGuard\`.
- Mandatory binary magic-byte file upload verification + LGPD email masking in logs.
`;
}
function renderPublicNotFoundHtml(pathname) {
  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>404 \u2014 P\xE1gina n\xE3o encontrada | Kore Base</title>
    <meta name="robots" content="noindex, nofollow" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <style>
      body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f8fafc;color:#0f172a;padding:24px}
      .card{max-width:440px;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:32px}
      h1{margin:0 0 8px;font-size:1.35rem}
      p{margin:0 0 20px;color:#475569;font-size:0.92rem;line-height:1.55}
      code{font-family:ui-monospace,monospace;background:#f1f5f9;padding:2px 6px;border-radius:4px}
      a{display:inline-block;background:#0f172a;color:#fff;text-decoration:none;padding:9px 16px;border-radius:6px;font-size:0.85rem;font-weight:500}
    </style>
  </head>
  <body>
    <main class="card">
      <h1>404 \u2014 P\xE1gina n\xE3o encontrada</h1>
      <p>O endere\xE7o solicitado <code>${escapeHtml(pathname.slice(0, 120))}</code> n\xE3o existe neste site.</p>
      <a href="/">Voltar para a p\xE1gina inicial</a>
    </main>
  </body>
</html>`;
}

// src/server.ts
function findMonorepoRoot(startDir = process.cwd()) {
  let current = path.resolve(startDir);
  for (let i = 0; i < 5; i++) {
    if (fs.existsSync(path.join(current, "packages", "shared")) && fs.existsSync(path.join(current, "apps", "web"))) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return path.resolve(startDir);
}
var MONOREPO_ROOT = findMonorepoRoot();
dotenv.config({ path: path.join(MONOREPO_ROOT, ".env") });
dotenv.config();
var NODE_ENV = process.env.NODE_ENV || "development";
var IS_PRODUCTION = NODE_ENV === "production";
var WEB_PORT = Number(process.env.WEB_PORT) || 4e3;
var PUBLIC_WEB_URL = (process.env.PUBLIC_WEB_URL || `http://localhost:${WEB_PORT}`).replace(
  /\/+$/,
  ""
);
var ADMIN_URL = (process.env.ADMIN_URL || "http://localhost:3000").replace(/\/+$/, "");
var API_INTERNAL_URL = (process.env.API_INTERNAL_URL || process.env.APP_URL || `http://127.0.0.1:${Number(process.env.API_PORT) || (IS_PRODUCTION ? 3e3 : 3001)}`).replace(/\/+$/, "");
var WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || "";
var AI_CRAWLERS_POLICY = process.env.AI_CRAWLERS_POLICY === "block" ? "block" : "allow";
function asyncHandler(fn) {
  return (req, res, next) => {
    try {
      Promise.resolve(fn(req, res, next)).catch(next);
    } catch (err) {
      next(err);
    }
  };
}
var ISR_TTL_MS = 6e4;
var MAX_ISR_CACHE_PAGES = 500;
var MAX_SEEN_REVALIDATION_SIGNATURES = 1e4;
var pageCache = /* @__PURE__ */ new Map();
var seenRevalidationSignatures = /* @__PURE__ */ new Map();
function verifyRevalidationWebhook(rawBody, signatureHeader, timestampSec) {
  if (!WEBHOOK_SECRET || WEBHOOK_SECRET.length < 16) {
    return { valid: false, reason: "WEBHOOK_SECRET not configured on web service" };
  }
  const nowSec = Math.floor(Date.now() / 1e3);
  if (!Number.isFinite(timestampSec) || Math.abs(nowSec - timestampSec) > 300) {
    return { valid: false, reason: "Timestamp outside 300s replay window" };
  }
  const expected = "v1=" + crypto.createHmac("sha256", WEBHOOK_SECRET).update(`${timestampSec}.`).update(rawBody).digest("hex");
  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(signatureHeader || "", "utf8");
  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    return { valid: false, reason: "Invalid HMAC-SHA256 signature" };
  }
  const replayKey = `${timestampSec}:${signatureHeader}`;
  const nowMs = Date.now();
  for (const [k, exp] of seenRevalidationSignatures) {
    if (exp > nowMs) break;
    seenRevalidationSignatures.delete(k);
  }
  if (seenRevalidationSignatures.has(replayKey)) {
    return { valid: false, reason: "Duplicate webhook replay rejected" };
  }
  if (seenRevalidationSignatures.size >= MAX_SEEN_REVALIDATION_SIGNATURES) {
    for (const [k, exp] of seenRevalidationSignatures) {
      if (exp <= nowMs) seenRevalidationSignatures.delete(k);
    }
    while (seenRevalidationSignatures.size >= MAX_SEEN_REVALIDATION_SIGNATURES) {
      const oldestKey = seenRevalidationSignatures.keys().next().value;
      if (oldestKey === void 0) break;
      seenRevalidationSignatures.delete(oldestKey);
    }
  }
  seenRevalidationSignatures.set(replayKey, nowMs + 3e5);
  return { valid: true };
}
async function fetchPublicPlatformStatus() {
  try {
    const res = await fetch(`${API_INTERNAL_URL}/api/public/status`, {
      signal: AbortSignal.timeout(1500)
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}
async function renderCachedPage(cacheKey, builder) {
  const cached = pageCache.get(cacheKey);
  const now = Date.now();
  if (cached && cached.expiresAt > now) {
    return { html: cached.html, hit: true };
  }
  const html = await builder();
  if (!pageCache.has(cacheKey) && pageCache.size >= MAX_ISR_CACHE_PAGES) {
    const oldestKey = pageCache.keys().next().value;
    if (oldestKey !== void 0) pageCache.delete(oldestKey);
  }
  pageCache.set(cacheKey, { html, expiresAt: now + ISR_TTL_MS });
  return { html, hit: false };
}
var app = express();
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()"
  );
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  if (IS_PRODUCTION) {
    res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  }
  res.setHeader(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "script-src 'none'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "font-src 'self'",
      "manifest-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'"
    ].join("; ")
  );
  next();
});
app.use(compression());
app.get("/healthz", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.json({
    status: "ok",
    service: "@kore-base/web",
    env: NODE_ENV,
    cachedPages: pageCache.size,
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  });
});
app.post(
  "/webhooks/revalidate",
  express.json({
    limit: "64kb",
    verify: (req, _res, buf) => {
      req.rawBody = Buffer.from(buf);
    }
  }),
  (req, res) => {
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    const signature = String(req.headers["x-webhook-signature"] || "");
    const timestampSec = Number(req.headers["x-webhook-timestamp"] || 0);
    const check = verifyRevalidationWebhook(req.rawBody ?? Buffer.alloc(0), signature, timestampSec);
    if (!check.valid) {
      const code = check.reason?.includes("Duplicate") ? 409 : 401;
      res.status(code).json({ error: check.reason });
      return;
    }
    const paths = Array.isArray(req.body?.paths) ? req.body.paths : [];
    if (paths.length === 0) {
      pageCache.clear();
    } else {
      for (const p of paths) {
        pageCache.delete(String(p));
      }
    }
    res.json({ revalidated: true, remainingCachedPages: pageCache.size });
  }
);
app.get("/robots.txt", (_req, res) => {
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.send(renderPublicRobotsTxt(PUBLIC_WEB_URL, AI_CRAWLERS_POLICY));
});
app.get("/sitemap.xml", (_req, res) => {
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.send(renderPublicSitemapXml(PUBLIC_WEB_URL));
});
app.get("/llms.txt", (_req, res) => {
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.send(renderPublicLlmsTxt(PUBLIC_WEB_URL));
});
app.get("/llms-full.txt", (_req, res) => {
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.send(renderPublicLlmsFullTxt(PUBLIC_WEB_URL));
});
var thisDir = path.dirname(fileURLToPath(import.meta.url));
var publicStaticDir = fs.existsSync(path.join(thisDir, "../public")) ? path.join(thisDir, "../public") : path.join(MONOREPO_ROOT, "apps", "web", "public");
app.use(
  express.static(publicStaticDir, {
    index: false,
    maxAge: "1d"
  })
);
app.get("/pt-BR", (_req, res) => {
  res.redirect(301, "/");
});
var LOCALE_ROUTES = {
  "/": "pt-BR",
  "/es": "es",
  "/en": "en"
};
app.get(
  ["/", "/es", "/en"],
  asyncHandler(async (req, res) => {
    const normalized = req.path.length > 1 ? req.path.replace(/\/+$/, "") : req.path;
    const locale = LOCALE_ROUTES[normalized] || "pt-BR";
    const { html, hit } = await renderCachedPage(normalized, async () => {
      const apiStatus = await fetchPublicPlatformStatus();
      return renderPublicLandingHtml({
        locale,
        publicWebUrl: PUBLIC_WEB_URL,
        adminConsoleUrl: ADMIN_URL,
        apiStatus
      });
    });
    res.setHeader("X-Cache", hit ? "HIT" : "MISS");
    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    res.status(200).type("html").send(html);
  })
);
app.get(
  "/docs",
  asyncHandler(async (_req, res) => {
    const { html, hit } = await renderCachedPage(
      "/docs",
      async () => renderPublicDocsHtml(PUBLIC_WEB_URL, ADMIN_URL)
    );
    res.setHeader("X-Cache", hit ? "HIT" : "MISS");
    res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
    res.status(200).type("html").send(html);
  })
);
app.use((req, res) => {
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.status(404).type("html").send(renderPublicNotFoundHtml(req.path));
});
app.use((err, req, res, _next) => {
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.setHeader("Cache-Control", "no-store");
  if (typeof err === "object" && err !== null && "type" in err && err.type === "entity.too.large") {
    res.status(413).json({ error: "Request payload too large" });
    return;
  }
  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json({ error: "Malformed JSON body" });
    return;
  }
  console.error(
    JSON.stringify({
      level: "error",
      service: "@kore-base/web",
      method: req.method,
      path: req.originalUrl,
      message: err instanceof Error ? err.message : String(err),
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    })
  );
  if (res.headersSent) return;
  const wantsJson = req.originalUrl.startsWith("/webhooks/") || req.originalUrl.startsWith("/healthz") || req.accepts(["html", "json"]) === "json";
  if (wantsJson) {
    res.status(500).json({ error: "Internal server error" });
    return;
  }
  res.status(500).type("html").send(
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>500 - Internal Server Error</title></head><body><h1>500</h1><p>Internal server error. Please try again shortly.</p></body></html>'
  );
});
var server = app.listen(WEB_PORT, "0.0.0.0", () => {
  console.log(
    JSON.stringify({
      level: "info",
      service: "@kore-base/web",
      msg: "Public Web SSR/ISR server listening",
      url: `http://0.0.0.0:${WEB_PORT}`,
      env: NODE_ENV,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    })
  );
});
var shutdown = (signal) => {
  console.log(
    JSON.stringify({
      level: "info",
      service: "@kore-base/web",
      msg: `Received ${signal}, shutting down Public Web server...`,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    })
  );
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => {
    process.exit(1);
  }, 5e3).unref();
};
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("unhandledRejection", (reason) => {
  console.error(
    JSON.stringify({
      level: "error",
      service: "@kore-base/web",
      event: "unhandledRejection",
      message: reason instanceof Error ? reason.message : String(reason),
      stack: reason instanceof Error ? reason.stack : void 0,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    })
  );
});
process.on("uncaughtExceptionMonitor", (err) => {
  console.error(
    JSON.stringify({
      level: "fatal",
      service: "@kore-base/web",
      event: "uncaughtExceptionMonitor",
      message: err instanceof Error ? err.message : String(err),
      stack: err instanceof Error ? err.stack : void 0,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    })
  );
});
//# sourceMappingURL=web-server.js.map
