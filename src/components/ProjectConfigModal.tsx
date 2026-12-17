import { type FormEvent, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileCode2, Loader2, Save, Settings2, X } from 'lucide-react';
import { getProjectConfig, saveProjectConfig } from '../api/client';
import type {
  ArchitectureRulesConfig,
  ProjectConfigDto,
  ProjectLoadResponse,
} from '../types/api';

interface ProjectConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfigSaved: (reloaded: ProjectLoadResponse) => Promise<void> | void;
}

function splitLinesOrComma(raw: string): string[] {
  return raw
    .split(/[\r\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function splitLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function formatAnnotationsMap(map: Record<string, string>): string {
  return Object.entries(map)
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
}

function parseAnnotationsMap(raw: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const line of splitLines(raw)) {
    const eq = line.indexOf('=');
    if (eq > 0) {
      const k = line.slice(0, eq).trim();
      const v = line.slice(eq + 1).trim();
      if (k) {
        result[k] = v || 'REQUEST';
      }
    } else if (line) {
      result[line] = 'REQUEST';
    }
  }
  return result;
}

export function ProjectConfigModal({
  isOpen,
  onClose,
  onConfigSaved,
}: ProjectConfigModalProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [configMeta, setConfigMeta] = useState<ProjectConfigDto | null>(null);

  const [additionalPathsText, setAdditionalPathsText] = useState('');
  const [excludeDirsText, setExcludeDirsText] = useState('');
  const [apiClientPrefixesText, setApiClientPrefixesText] = useState('');
  const [connectionFactoryText, setConnectionFactoryText] = useState('');
  const [dependencyPackagesText, setDependencyPackagesText] = useState('');
  const [customAnnotationsText, setCustomAnnotationsText] = useState('');
  const [publicRoutesText, setPublicRoutesText] = useState('');
  const [architectureRulesText, setArchitectureRulesText] = useState('');
  const [includeTests, setIncludeTests] = useState(false);
  const [decompileBinaryJars, setDecompileBinaryJars] = useState(true);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    setError(null);
    void getProjectConfig()
      .then((cfg) => {
        if (cancelled) return;
        setConfigMeta(cfg);
        setAdditionalPathsText(cfg.additionalProjectPaths.join('\n'));
        setExcludeDirsText(cfg.excludeDirs.join(', '));
        setApiClientPrefixesText(cfg.customApiClientPrefixes.join(', '));
        setConnectionFactoryText(cfg.connectionFactoryMethods.join(', '));
        setDependencyPackagesText(cfg.dependencyPackages.join('\n'));
        setCustomAnnotationsText(formatAnnotationsMap(cfg.customHttpAnnotations));
        setPublicRoutesText(cfg.publicRoutes.join('\n'));
        const rules = cfg.architectureRules;
        const hasAnyRules = Boolean(
          rules &&
            (rules.forbidCall.length > 0 ||
              rules.forbidModuleDependency.length > 0 ||
              rules.requireAnnotation.length > 0),
        );
        setArchitectureRulesText(hasAnyRules ? JSON.stringify(rules, null, 2) : '');
        setIncludeTests(cfg.includeTests);
        setDecompileBinaryJars(cfg.decompileBinaryJars);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Erro ao carregar .methodmesh/config.json');
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, isSaving, onClose]);

  if (!isOpen) {
    return null;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    let parsedRules: ArchitectureRulesConfig | undefined;
    const rawRules = architectureRulesText.trim();
    if (rawRules) {
      try {
        const parsed = JSON.parse(rawRules) as Partial<ArchitectureRulesConfig>;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('architectureRules deve ser um objeto JSON válido.');
        }
        parsedRules = {
          forbidCall: Array.isArray(parsed.forbidCall) ? parsed.forbidCall : [],
          forbidModuleDependency: Array.isArray(parsed.forbidModuleDependency)
            ? parsed.forbidModuleDependency
            : [],
          requireAnnotation: Array.isArray(parsed.requireAnnotation)
            ? parsed.requireAnnotation
            : [],
        };
      } catch (parseErr) {
        setError(
          `JSON inválido em Regras Arquiteturais: ${
            parseErr instanceof Error ? parseErr.message : 'erro de sintaxe'
          }`,
        );
        return;
      }
    } else {
      parsedRules = {
        forbidCall: [],
        forbidModuleDependency: [],
        requireAnnotation: [],
      };
    }

    setIsSaving(true);
    try {
      const response = await saveProjectConfig({
        additionalProjectPaths: splitLines(additionalPathsText),
        excludeDirs: splitLinesOrComma(excludeDirsText),
        customHttpAnnotations: parseAnnotationsMap(customAnnotationsText),
        customApiClientPrefixes: splitLinesOrComma(apiClientPrefixesText),
        dependencyPackages: splitLinesOrComma(dependencyPackagesText),
        connectionFactoryMethods: splitLinesOrComma(connectionFactoryText),
        publicRoutes: splitLinesOrComma(publicRoutesText),
        includeTests,
        decompileBinaryJars,
        architectureRules: parsedRules,
      });
      await onConfigSaved(response.reloadedProject);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar configuração');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 backdrop-blur-[2px] pt-[5vh] px-3 sm:px-4 pb-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isSaving) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-[740px] max-h-[88vh] flex flex-col rounded-xl border border-white/[0.1] bg-[#121316] shadow-[0_28px_80px_rgba(0,0,0,0.8)] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/[0.07] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-7 w-7 rounded-md border border-[#2DD4BF]/30 bg-[#2DD4BF]/10 flex items-center justify-center text-[#5EEAD4] shrink-0">
              <Settings2 className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[13px] font-semibold text-[#F7F8F8] truncate">
                Configurações do Projeto (.methodmesh/config.json)
              </h2>
              <p className="font-mono text-[10.5px] text-[#8A8F98] truncate">
                {configMeta?.configFileFound
                  ? configMeta.configPath
                  : 'Será criado automaticamente na raiz ao salvar'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            aria-label="Fechar"
            className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#6E727B] hover:text-[#F7F8F8] hover:bg-white/[0.06] transition cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={(e) => void handleSubmit(e)} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto p-4 space-y-4 text-[12px]">
            {error && (
              <div className="rounded-md border border-[#E5484D]/35 bg-[#E5484D]/10 px-3 py-2 text-[#F2B8B5]">
                {error}
              </div>
            )}

            {configMeta?.warnings && configMeta.warnings.length > 0 && (
              <div className="rounded-md border border-[#E5A93B]/35 bg-[#E5A93B]/10 px-3 py-2 text-[#F6D38A] space-y-1">
                <div className="font-medium flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Avisos detectados ao ler o arquivo atual:
                </div>
                {configMeta.warnings.map((w, idx) => (
                  <div key={idx} className="font-mono text-[11px] break-words">
                    • {w}
                  </div>
                ))}
              </div>
            )}

            {isLoading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-[#8A8F98]">
                <Loader2 className="h-4 w-4 animate-spin text-[#5E6AD2]" />
                Carregando configuração...
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <label className="block font-medium text-[#E3E4E8] mb-1">
                      Serviços Adicionais (Cross-Service Mesh)
                    </label>
                    <p className="text-[11px] text-[#8A8F98] mb-1.5">
                      1 caminho por linha (absoluto ou relativo, ex.: <code className="font-mono">../billing-service</code>).
                    </p>
                    <textarea
                      rows={3}
                      value={additionalPathsText}
                      onChange={(e) => setAdditionalPathsText(e.target.value)}
                      placeholder="../billing-service&#10;C:\Projects\inventory-service"
                      className="w-full rounded-md border border-white/[0.09] bg-[#0C0D0F] px-3 py-2 font-mono text-[11.5px] text-[#F7F8F8] placeholder:text-[#52555E] focus:border-[#5E6AD2] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-[#E3E4E8] mb-1">
                      Pastas ignoradas (<code className="font-mono">excludeDirs</code>)
                    </label>
                    <input
                      type="text"
                      value={excludeDirsText}
                      onChange={(e) => setExcludeDirsText(e.target.value)}
                      placeholder="generated, target, build"
                      className="w-full h-8 rounded-md border border-white/[0.09] bg-[#0C0D0F] px-3 font-mono text-[11.5px] text-[#F7F8F8] placeholder:text-[#52555E] focus:border-[#5E6AD2] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-[#E3E4E8] mb-1">
                      Prefixos de Client HTTP customizados
                    </label>
                    <input
                      type="text"
                      value={apiClientPrefixesText}
                      onChange={(e) => setApiClientPrefixesText(e.target.value)}
                      placeholder="httpClient, legacyGateway"
                      className="w-full h-8 rounded-md border border-white/[0.09] bg-[#0C0D0F] px-3 font-mono text-[11.5px] text-[#F7F8F8] placeholder:text-[#52555E] focus:border-[#5E6AD2] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-[#E3E4E8] mb-1">
                      Métodos factory de conexão (<code className="font-mono">connectionFactoryMethods</code>)
                    </label>
                    <input
                      type="text"
                      value={connectionFactoryText}
                      onChange={(e) => setConnectionFactoryText(e.target.value)}
                      placeholder="getConnection, clientFor"
                      className="w-full h-8 rounded-md border border-white/[0.09] bg-[#0C0D0F] px-3 font-mono text-[11.5px] text-[#F7F8F8] placeholder:text-[#52555E] focus:border-[#5E6AD2] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-[#E3E4E8] mb-1">
                      Rotas públicas (<code className="font-mono">publicRoutes</code>)
                    </label>
                    <input
                      type="text"
                      value={publicRoutesText}
                      onChange={(e) => setPublicRoutesText(e.target.value)}
                      placeholder="/health, /public/**, /webhooks/**"
                      className="w-full h-8 rounded-md border border-white/[0.09] bg-[#0C0D0F] px-3 font-mono text-[11.5px] text-[#F7F8F8] placeholder:text-[#52555E] focus:border-[#5E6AD2] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-[#E3E4E8] mb-1">
                      Pacotes de libs externas (<code className="font-mono">dependencyPackages</code>)
                    </label>
                    <p className="text-[11px] text-[#8A8F98] mb-1">
                      Opcional — vazio libera todas as libs do POM/Gradle.
                    </p>
                    <textarea
                      rows={3}
                      value={dependencyPackagesText}
                      onChange={(e) => setDependencyPackagesText(e.target.value)}
                      placeholder="com.acme.common&#10;com.acme.http"
                      className="w-full rounded-md border border-white/[0.09] bg-[#0C0D0F] px-3 py-2 font-mono text-[11.5px] text-[#F7F8F8] placeholder:text-[#52555E] focus:border-[#5E6AD2] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-[#E3E4E8] mb-1">
                      Anotações HTTP customizadas (<code className="font-mono">Nome=VERBO</code>)
                    </label>
                    <p className="text-[11px] text-[#8A8F98] mb-1">
                      1 por linha (<code className="font-mono">GET</code>, <code className="font-mono">POST</code>, <code className="font-mono">CONTROLLER</code>, <code className="font-mono">CLIENT</code>).
                    </p>
                    <textarea
                      rows={3}
                      value={customAnnotationsText}
                      onChange={(e) => setCustomAnnotationsText(e.target.value)}
                      placeholder="InternalGet=GET&#10;BaseApiController=CONTROLLER"
                      className="w-full rounded-md border border-white/[0.09] bg-[#0C0D0F] px-3 py-2 font-mono text-[11.5px] text-[#F7F8F8] placeholder:text-[#52555E] focus:border-[#5E6AD2] focus:outline-none"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block font-medium text-[#E3E4E8] mb-1">
                      Regras arquiteturais declarativas (<code className="font-mono">architectureRules</code> JSON)
                    </label>
                    <p className="text-[11px] text-[#8A8F98] mb-1.5">
                      Suporta <code className="font-mono">forbidCall</code>,{' '}
                      <code className="font-mono">forbidModuleDependency</code> e{' '}
                      <code className="font-mono">requireAnnotation</code> (validado no Diagnóstico e no CLI{' '}
                      <code className="font-mono">--check</code>).
                    </p>
                    <textarea
                      rows={5}
                      value={architectureRulesText}
                      onChange={(e) => setArchitectureRulesText(e.target.value)}
                      placeholder={'{\n  "forbidCall": [{ "from": "..controller..", "to": "..repository..", "message": "Controllers devem chamar Services" }],\n  "forbidModuleDependency": [{ "from": "billing", "to": "shipping" }],\n  "requireAnnotation": [{ "package": "..service..", "annotation": "Service", "onPublicMethods": false }]\n}'}
                      className="w-full rounded-md border border-white/[0.09] bg-[#0C0D0F] px-3 py-2 font-mono text-[11.5px] text-[#F7F8F8] placeholder:text-[#52555E] focus:border-[#5E6AD2] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-3 space-y-2.5">
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeTests}
                      onChange={(e) => setIncludeTests(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#5E6AD2] cursor-pointer"
                    />
                    <span className="text-[#E3E4E8]">
                      Incluir fontes de teste (<code className="font-mono text-[11px]">src/test/java</code> / <code className="font-mono text-[11px]">src/test/kotlin</code>) por padrão
                    </span>
                  </label>

                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={decompileBinaryJars}
                      onChange={(e) => setDecompileBinaryJars(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#5E6AD2] cursor-pointer"
                    />
                    <span className="text-[#E3E4E8]">
                      Descompilar JARs binários sem <code className="font-mono text-[11px]">-sources.jar</code> usando Vineflower (modo read-only)
                    </span>
                  </label>
                </div>
              </>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-white/[0.07] bg-[#0E0F12] shrink-0">
            <div className="flex items-center gap-1.5 text-[11px] text-[#8A8F98] min-w-0">
              {configMeta?.configFileFound ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#46A758] shrink-0" />
                  <span className="truncate">Salva direto em .methodmesh/config.json</span>
                </>
              ) : (
                <>
                  <FileCode2 className="h-3.5 w-3.5 text-[#8A8F98] shrink-0" />
                  <span className="truncate">Criará .methodmesh/config.json ao salvar</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isSaving}
                onClick={onClose}
                className="h-8 rounded-md border border-white/[0.08] bg-white/[0.03] px-3 text-[12px] text-[#C8CBD0] hover:text-[#F7F8F8] hover:bg-white/[0.06] transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isLoading || isSaving}
                className="h-8 inline-flex items-center gap-1.5 rounded-md bg-[#5E6AD2] px-3.5 text-[12px] font-medium text-white hover:bg-[#6E7BF2] transition disabled:opacity-45 cursor-pointer"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Salvando e reindexando...
                  </>
                ) : (
                  <>
                    <Save className="h-3.5 w-3.5" />
                    Salvar e Reindexar
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
