import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  Locale,
  getCrmOnboardingTranslations,
  getCrmS04Translations,
  getCrmS05Translations,
  getCrmS06Translations,
  getCrmS07Translations,
  getCrmS08Translations,
  getCrmS09Translations,
  getCrmS10Translations,
  getCrmS11Translations,
  getCrmS12Translations,
  getCrmShellTranslations,
  getCrmTranslations,
  translations,
} from '@kore-base/shared';

const LOCALES: Locale[] = ['pt-BR', 'es', 'en'];

const DICTIONARIES: Array<{ name: string; get: (locale: Locale) => unknown }> = [
  { name: 'core.translations', get: (l) => translations[l] },
  { name: 'crm-i18n', get: getCrmTranslations },
  { name: 'crm-navigation', get: getCrmShellTranslations },
  { name: 'crm-onboarding', get: getCrmOnboardingTranslations },
  { name: 'crm-dashboard-contacts', get: getCrmS04Translations },
  { name: 'crm-opportunities-calendars', get: getCrmS05Translations },
  { name: 'crm-conversations', get: getCrmS06Translations },
  { name: 'crm-payments', get: getCrmS07Translations },
  { name: 'crm-automation', get: getCrmS08Translations },
  { name: 'crm-ai-studio-agents', get: getCrmS09Translations },
  { name: 'crm-marketing-sites', get: getCrmS10Translations },
  { name: 'crm-s11-modules', get: getCrmS11Translations },
  { name: 'crm-s12-settings-agency', get: getCrmS12Translations },
];

const PT_UNACCENTED_WORDS = [
  'acao', 'acoes', 'configuracao', 'configuracoes', 'integracao', 'integracoes',
  'automacao', 'automacoes', 'avaliacao', 'avaliacoes', 'reputacao', 'conversacao',
  'conversacoes', 'notificacao', 'notificacoes', 'transacao', 'transacoes',
  'comissao', 'comissoes', 'pagina', 'paginas', 'usuario', 'usuarios',
  'codigo', 'codigos', 'numero', 'numeros', 'disponivel', 'disponiveis',
  'historico', 'reuniao', 'reunioes', 'calendario', 'agencia',
  'relatorio', 'relatorios', 'midia', 'analise', 'analises',
  'metrica', 'metricas', 'voce', 'nao', 'tambem', 'unico', 'unica',
  'ultimo', 'ultima', 'proximo', 'proxima', 'padrao', 'padroes',
  'titulo', 'descricao', 'concluido', 'concluida', 'excluido', 'excluida',
  'valido', 'invalido', 'obrigatorio', 'obrigatoria', 'credito', 'creditos',
  'cartao', 'cartoes', 'cobranca', 'cobrancas', 'endereco', 'funcao', 'funcoes',
  'permissao', 'permissoes', 'sessao', 'sessoes', 'versao', 'versoes',
  'conexao', 'conexoes', 'opcao', 'opcoes', 'informacao', 'informacoes',
  'solicitacao', 'solicitacoes', 'publicacao', 'publicacoes',
  'atualizacao', 'atualizacoes', 'exportacao', 'importacao',
  'criacao', 'edicao', 'exclusao', 'revisao', 'previsao',
  'negociacao', 'comunicacao', 'organizacao', 'localizacao',
  'dominio', 'dominios', 'conteudo', 'conteudos', 'sincronizacao',
  'verificacao', 'metodo', 'metodos', 'periodo', 'periodos',
];

const ES_UNACCENTED_WORDS = [
  'accion', 'configuracion', 'integracion', 'automatizacion', 'evaluacion',
  'reputacion', 'conversacion', 'notificacion', 'transaccion', 'comision',
  'pagina', 'paginas', 'codigo', 'codigos', 'numero', 'numeros', 'reunion',
  'informacion', 'publicacion', 'actualizacion', 'exportacion', 'importacion',
  'creacion', 'edicion', 'eliminacion', 'revision', 'prevision', 'negociacion',
  'comunicacion', 'organizacion', 'ubicacion', 'telefonico', 'telefonica',
  'analitica', 'auditoria', 'rapido', 'rapida', 'proximo', 'proxima',
  'ultimo', 'ultima', 'titulo', 'descripcion', 'credito', 'creditos', 'cupon',
  'direccion', 'funcion', 'sesion', 'version', 'conexion', 'opcion',
  'resena', 'resenas', 'campana', 'campanas', 'envio', 'buzon', 'dueno',
  'exito', 'estadistica', 'estadisticas', 'grafica', 'graficas',
  'grafico', 'graficos', 'metrica', 'metricas', 'modulo', 'modulos',
  'metodo', 'metodos', 'deposito', 'gestion', 'atencion', 'seccion',
  'secciones', 'suscripcion', 'facturacion', 'cotizacion',
  'sincronizacion', 'verificacion', 'anadir', 'busqueda', 'contrasena',
];

function collectPathsAndStrings(
  obj: unknown,
  prefix = '',
  paths = new Set<string>(),
  strings: Array<{ path: string; value: string }> = []
): { paths: Set<string>; strings: Array<{ path: string; value: string }> } {
  if (typeof obj === 'string') {
    paths.add(prefix);
    strings.push({ path: prefix, value: obj });
    return { paths, strings };
  }
  if (Array.isArray(obj)) {
    paths.add(`${prefix}#len=${obj.length}`);
    obj.forEach((item, idx) => collectPathsAndStrings(item, `${prefix}[${idx}]`, paths, strings));
    return { paths, strings };
  }
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      const next = prefix ? `${prefix}.${k}` : k;
      collectPathsAndStrings(v, next, paths, strings);
    }
  }
  return { paths, strings };
}

function sanitizeForDiacriticsCheck(raw: string): string {
  return raw
    .replace(/\{\{[^}]*\}\}/g, '')
    .replace(/\{[^}]*\}/g, '')
    .replace(/@[a-zA-Z0-9_]+/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\/[a-zA-Z0-9_./-]+/g, '')
    .trim();
}

test('QA-02: all 13 i18n dictionaries maintain exact key parity across pt-BR, es, and en', () => {
  for (const dict of DICTIONARIES) {
    const byLocale = Object.fromEntries(
      LOCALES.map((loc) => [loc, collectPathsAndStrings(dict.get(loc))])
    ) as Record<Locale, { paths: Set<string>; strings: Array<{ path: string; value: string }> }>;

    const baseKeys = [...byLocale.en.paths].sort();
    for (const loc of ['pt-BR', 'es'] as Locale[]) {
      const locKeys = [...byLocale[loc].paths].sort();
      const missing = baseKeys.filter((k) => !byLocale[loc].paths.has(k));
      const extra = locKeys.filter((k) => !byLocale.en.paths.has(k));
      assert.deepEqual(
        missing,
        [],
        `${dict.name} (${loc}) is missing keys present in en: ${missing.slice(0, 5).join(', ')}`
      );
      assert.deepEqual(
        extra,
        [],
        `${dict.name} (${loc}) has extra keys not in en: ${extra.slice(0, 5).join(', ')}`
      );
    }
  }
});

test('QA-02: pt-BR and es dictionaries contain zero unaccented diacritic regressions', () => {
  const ptRegex = new RegExp(`\\b(${PT_UNACCENTED_WORDS.join('|')})\\b`, 'i');
  const esRegex = new RegExp(`\\b(${ES_UNACCENTED_WORDS.join('|')})\\b`, 'i');

  const violations: string[] = [];
  for (const dict of DICTIONARIES) {
    for (const { path: keyPath, value } of collectPathsAndStrings(dict.get('pt-BR')).strings) {
      const clean = sanitizeForDiacriticsCheck(value);
      const m = clean.match(ptRegex);
      if (m) violations.push(`[pt-BR] ${dict.name}.${keyPath} -> "${m[0]}" in "${value}"`);
    }
    for (const { path: keyPath, value } of collectPathsAndStrings(dict.get('es')).strings) {
      const clean = sanitizeForDiacriticsCheck(value);
      const m = clean.match(esRegex);
      if (m) violations.push(`[es] ${dict.name}.${keyPath} -> "${m[0]}" in "${value}"`);
    }
  }

  assert.deepEqual(violations, [], `Unaccented diacritic violations:\n${violations.join('\n')}`);
});

test('QA-02: native diacritics present in pt-BR/es and GHL en terminology preserved', () => {
  const ptAll = collectPathsAndStrings(getCrmShellTranslations('pt-BR')).strings.map((s) => s.value).join(' ');
  const esAll = collectPathsAndStrings(getCrmShellTranslations('es')).strings.map((s) => s.value).join(' ');
  assert.match(ptAll, /[áâãéêíóôõúç]/i, 'pt-BR shell dictionary must use native Portuguese diacritics');
  assert.match(esAll, /[áéíóúñ¿¡]/i, 'es shell dictionary must use native Spanish diacritics');

  const shellEn = getCrmShellTranslations('en');
  assert.equal(shellEn.subAccountModules.dashboard, 'Dashboard');
  assert.equal(shellEn.subAccountModules.conversations, 'Conversations');
  assert.equal(shellEn.subAccountModules.calendars, 'Calendars');
  assert.equal(shellEn.subAccountModules.contacts, 'Contacts');
  assert.equal(shellEn.subAccountModules.opportunities, 'Opportunities');
  assert.equal(shellEn.subAccountModules.payments, 'Payments');
  assert.equal(shellEn.subAccountModules.automation, 'Automation');
  assert.equal(shellEn.subAccountModules.sites, 'Sites');
  assert.equal(shellEn.subAccountModules.marketing, 'Marketing');
  assert.equal(shellEn.subAccountModules.reputation, 'Reputation');
  assert.equal(shellEn.subAccountModules.reporting, 'Reporting');
  assert.equal(shellEn.subAccountModules.settings, 'Settings');
});

test('QA-02: admin components have zero known hardcoded English UI leak regressions', () => {
  const adminComponentsDir = path.resolve(
    path.dirname(new URL(import.meta.url).pathname),
    '../../../../apps/admin/src/components'
  );
  const bannedHardcodedLiterals = [
    '>Contact not found.<',
    '>Active Opportunities:',
    'placeholder="New task title..."',
    '>Add Task<',
    '>Upload Guard: Max 5 MB',
    'aria-label="Refresh logs"',
    'aria-label="Filter log category"',
    'aria-label="Remove member"',
    'aria-label="Language selector"',
    'aria-label="Previous slide"',
    'aria-label="Next slide"',
    'aria-label="Enable Gemini"',
    'aria-label="Enable Llama"',
    '>Brand Color<',
    '>Greeting Message<',
    '>Embed Snippet<',
    '>Frame-Ancestors & SSO Isolation Enforced<',
    '>Edge Publishing Status<',
    'Zero workflows with errors.\n                    </td>',
    '>Site Performance Breakdown<',
    'aria-label="Close search"',
    'aria-label="Open menu"',
    'aria-label="Close sidebar"',
    'placeholder="New conversation agent name"',
    'placeholder="Search files..."',
    '>All types<',
    '>Owner Email<',
    'placeholder="Signer Name"',
    'placeholder="Typed Signature"',
    '>Cancel subscription<',
    '>Auto-create invoice on failed charge<',
    '>Prices already include tax<',
  ];

  const found: string[] = [];
  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.tsx')) {
        const content = fs.readFileSync(full, 'utf8');
        for (const needle of bannedHardcodedLiterals) {
          if (content.includes(needle)) {
            found.push(`${path.relative(adminComponentsDir, full)}: ${needle}`);
          }
        }
      }
    }
  }
  walk(adminComponentsDir);
  assert.deepEqual(found, [], `Hardcoded English UI leaks detected:\n${found.join('\n')}`);
});
