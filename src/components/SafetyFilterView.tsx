import { useState } from 'react';
import { Lock, Plus, ShieldCheck, Trash2, Unlock } from 'lucide-react';
import type {
  AgeBand,
  ModerationAction,
  ModerationLogEntry,
  SafetyConfig,
  SafetyTopicsConfig,
} from '../types/assistant.ts';

interface SafetyFilterViewProps {
  config: SafetyConfig;
  logs: ModerationLogEntry[];
  onChangeConfig: (next: SafetyConfig) => void;
  onClearLogs: () => void;
}

const AGE_BANDS: Array<{ value: AgeBand; label: string; desc: string }> = [
  { value: '4-6', label: '4 a 6 anos', desc: 'Frases bem curtas e palavras simples.' },
  { value: '7-9', label: '7 a 9 anos', desc: 'Curiosidades claras com exemplos do dia a dia.' },
  { value: '10-12', label: '10 a 12 anos', desc: 'Respostas criativas, educativas e diretas.' },
];

const TOPIC_TOGGLES: Array<{
  key: keyof SafetyTopicsConfig;
  label: string;
  description: string;
}> = [
  {
    key: 'blockViolence',
    label: 'Bloquear violência e brigas',
    description: 'Evita armas, ferimentos e situações de agressão física.',
  },
  {
    key: 'blockProfanity',
    label: 'Filtrar linguagem imprópria',
    description: 'Substitui palavrões e xingamentos por convites gentis.',
  },
  {
    key: 'blockPersonalData',
    label: 'Proteger dados pessoais',
    description: 'Orienta a criança a não enviar endereço, telefone, e-mail ou senhas.',
  },
  {
    key: 'blockScary',
    label: 'Evitar temas assustadores',
    description: 'Bloqueia histórias de terror, monstros e pesadelos.',
  },
  {
    key: 'blockAdult',
    label: 'Bloquear conteúdo adulto',
    description: 'Impede conversas sobre drogas, álcool, apostas ou temas impróprios.',
  },
];

const ACTION_LABEL: Record<ModerationAction, { text: string; className: string }> = {
  permitido: { text: 'Permitido', className: 'text-emerald-700' },
  redirecionado: { text: 'Redirecionado', className: 'text-amber-700' },
  bloqueado: { text: 'Bloqueado', className: 'text-red-700' },
};

export function SafetyFilterView({
  config,
  logs,
  onChangeConfig,
  onClearLogs,
}: SafetyFilterViewProps) {
  const [newWord, setNewWord] = useState('');
  const [wordError, setWordError] = useState('');
  const [unlocked, setUnlocked] = useState(!config.parentalPinEnabled);
  const [pinAttempt, setPinAttempt] = useState('');
  const [pinError, setPinError] = useState('');

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinAttempt === config.parentalPin) {
      setUnlocked(true);
      setPinError('');
      setPinAttempt('');
    } else {
      setPinError('PIN incorreto. No protótipo, o PIN padrão é 1234.');
    }
  };

  const handleAddWord = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newWord.trim().toLowerCase();
    if (!cleaned) {
      setWordError('Digite uma palavra ou expressão.');
      return;
    }
    if (config.customBlockedWords.includes(cleaned)) {
      setWordError('Essa palavra já está na lista de bloqueio.');
      return;
    }
    setWordError('');
    onChangeConfig({
      ...config,
      customBlockedWords: [...config.customBlockedWords, cleaned],
    });
    setNewWord('');
  };

  const handleRemoveWord = (word: string) => {
    onChangeConfig({
      ...config,
      customBlockedWords: config.customBlockedWords.filter((w) => w !== word),
    });
  };

  const allowedCount = logs.filter((l) => l.action === 'permitido').length;
  const filteredCount = logs.filter((l) => l.action !== 'permitido').length;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Filtro Parental e Segurança
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Todas as mensagens passam por duas camadas: um filtro local determinístico antes de chamar o Gemini e uma instrução de sistema rígida adaptada à idade da criança.
          </p>
        </div>

        <div className="flex items-center gap-6 text-sm">
          <div>
            <div className="font-mono text-lg font-semibold tabular-nums text-emerald-700">
              {allowedCount}
            </div>
            <div className="text-xs text-slate-500">Permitidas</div>
          </div>
          <div className="h-8 w-px bg-slate-200" aria-hidden="true" />
          <div>
            <div className="font-mono text-lg font-semibold tabular-nums text-amber-700">
              {filteredCount}
            </div>
            <div className="text-xs text-slate-500">Filtradas</div>
          </div>
        </div>
      </div>

      {!unlocked ? (
        <form
          onSubmit={handleUnlock}
          className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center"
        >
          <Lock className="mx-auto mb-3 h-8 w-8 text-slate-700" />
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Área protegida para responsáveis
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Digite o PIN de 4 dígitos para alterar as regras de conversa. (PIN padrão do protótipo: <span className="font-mono font-medium text-slate-900">1234</span>)
          </p>
          <div className="mt-5 flex gap-2">
            <label htmlFor="parental-pin-input" className="sr-only">
              PIN dos responsáveis
            </label>
            <input
              id="parental-pin-input"
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pinAttempt}
              onChange={(e) => setPinAttempt(e.target.value.replace(/\D/g, ''))}
              placeholder="••••"
              className="h-11 flex-1 rounded-lg border border-slate-300 px-3 text-center font-mono text-lg tracking-[0.4em] text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
            <button
              type="submit"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-teal-600 px-5 text-sm font-medium text-white hover:bg-teal-700"
            >
              <Unlock className="h-4 w-4" />
              Entrar
            </button>
          </div>
          {pinError && (
            <p className="mt-2 text-xs font-medium text-red-600" role="alert">
              {pinError}
            </p>
          )}
        </form>
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left column: identity + age + topics */}
          <div className="space-y-6 lg:col-span-7">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Perfil do assistente
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    onChangeConfig({
                      ...config,
                      parentalPinEnabled: !config.parentalPinEnabled,
                    })
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  {config.parentalPinEnabled ? (
                    <>
                      <Lock className="h-3.5 w-3.5 text-teal-600" />
                      Exigir PIN ativo
                    </>
                  ) : (
                    <>
                      <Unlock className="h-3.5 w-3.5 text-slate-400" />
                      Sem PIN ao abrir
                    </>
                  )}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="robot-name-input"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Nome do robô na tela
                  </label>
                  <input
                    id="robot-name-input"
                    type="text"
                    maxLength={20}
                    value={config.assistantName}
                    onChange={(e) =>
                      onChangeConfig({ ...config, assistantName: e.target.value })
                    }
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="child-name-input"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Nome da criança
                  </label>
                  <input
                    id="child-name-input"
                    type="text"
                    maxLength={32}
                    value={config.childName}
                    onChange={(e) =>
                      onChangeConfig({ ...config, childName: e.target.value })
                    }
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="max-sentences-range"
                    className="flex items-center justify-between text-xs font-medium text-slate-700"
                  >
                    <span>Tamanho máximo</span>
                    <span className="font-mono tabular-nums text-slate-900">
                      {config.maxAnswerSentences} {config.maxAnswerSentences === 1 ? 'frase' : 'frases'}
                    </span>
                  </label>
                  <input
                    id="max-sentences-range"
                    type="range"
                    min={1}
                    max={4}
                    step={1}
                    value={config.maxAnswerSentences}
                    onChange={(e) =>
                      onChangeConfig({
                        ...config,
                        maxAnswerSentences: Number(e.target.value),
                      })
                    }
                    className="mt-3 w-full cursor-pointer accent-teal-600"
                  />
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700">
                  Faixa etária
                </span>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {AGE_BANDS.map((band) => {
                    const active = config.ageBand === band.value;
                    return (
                      <button
                        key={band.value}
                        type="button"
                        onClick={() => onChangeConfig({ ...config, ageBand: band.value })}
                        className={`rounded-xl border p-3 text-left transition-colors ${
                          active
                            ? 'border-teal-600 bg-teal-50/70 text-slate-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div className="text-sm font-semibold">{band.label}</div>
                        <div className="mt-0.5 text-xs text-slate-500">{band.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Regras de proteção
              </h2>
              <div className="mt-4 divide-y divide-slate-100">
                {TOPIC_TOGGLES.map((topic) => {
                  const enabled = config.topics[topic.key];
                  return (
                    <div
                      key={topic.key}
                      className="flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
                    >
                      <div>
                        <div className="text-sm font-medium text-slate-900">{topic.label}</div>
                        <div className="text-xs text-slate-500">{topic.description}</div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        aria-label={topic.label}
                        onClick={() =>
                          onChangeConfig({
                            ...config,
                            topics: {
                              ...config.topics,
                              [topic.key]: !enabled,
                            },
                          })
                        }
                        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 ${
                          enabled ? 'bg-teal-600' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                            enabled ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Right column: custom words + moderation log */}
          <div className="space-y-6 lg:col-span-5">
            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-teal-600" />
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Palavras bloqueadas
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Sincronizadas diretamente com o arquivo <span className="font-mono">gemini_safe.h</span> do ESP32-S3.
              </p>

              <form onSubmit={handleAddWord} className="mt-4 flex gap-2">
                <label htmlFor="custom-word-input" className="sr-only">
                  Adicionar palavra bloqueada
                </label>
                <input
                  id="custom-word-input"
                  type="text"
                  value={newWord}
                  onChange={(e) => setNewWord(e.target.value)}
                  placeholder="Adicionar palavra ou frase"
                  className="h-10 flex-1 rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
                <button
                  type="submit"
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-sm font-medium text-white whitespace-nowrap shrink-0 hover:bg-slate-800"
                >
                  <Plus className="h-4 w-4" />
                  Bloquear
                </button>
              </form>
              {wordError && (
                <p className="mt-1.5 text-xs font-medium text-red-600" role="alert">
                  {wordError}
                </p>
              )}

              <div className="mt-4 divide-y divide-slate-100">
                {config.customBlockedWords.length === 0 ? (
                  <p className="py-3 text-xs text-slate-500">
                    Nenhuma palavra customizada cadastrada.
                  </p>
                ) : (
                  config.customBlockedWords.map((word) => (
                    <div
                      key={word}
                      className="flex items-center justify-between py-2.5 text-sm text-slate-800"
                    >
                      <span className="font-mono text-xs">{word}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveWord(word)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                        aria-label={`Remover palavra ${word}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Registro de moderação
                </h2>
                {logs.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearLogs}
                    className="text-xs font-medium text-slate-500 hover:text-slate-900"
                  >
                    Limpar
                  </button>
                )}
              </div>

              {logs.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">
                  Nenhuma conversa registrada nesta sessão.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-slate-100 max-h-[360px] overflow-y-auto pr-1">
                  {logs.map((entry) => {
                    const meta = ACTION_LABEL[entry.action];
                    return (
                      <div key={entry.id} className="py-3 first:pt-0 last:pb-0">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className={`font-semibold ${meta.className}`}>{meta.text}</span>
                          <span className="font-mono tabular-nums text-slate-400">
                            {entry.timestamp}
                          </span>
                        </div>
                        <p className="mt-1 text-sm font-medium text-slate-900 line-clamp-1">
                          “{entry.promptPreview}”
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">{entry.detail}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
