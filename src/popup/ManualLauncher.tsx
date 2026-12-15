import { IconChevronDown, IconLink, IconPlayerPlay } from '@tabler/icons-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Textarea } from '../components/ui/textarea';
import { MAX_URL_LENGTH } from '../shared/constants';
import { t, type TranslationKey } from '../shared/i18n';
import { buildManualPayload, ManualStreamLaunchSchema, parseManualHeadersText } from '../shared/messages';
import { validHttpUrl } from '../shared/redaction';
import type { Language, ManualStreamLaunch } from '../shared/types';

interface ManualLauncherProps {
  language: Language;
  busy: boolean;
  onLaunch(data: ManualStreamLaunch): void;
}

export function ManualLauncher({ language, busy, onLaunch }: ManualLauncherProps) {
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<'GET' | 'POST'>('GET');
  const [error, setError] = useState<TranslationKey>();
  const section = useRef<HTMLElement>(null);
  const urlInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) urlInput.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => section.current?.scrollIntoView({ block: 'nearest' }));
    return () => cancelAnimationFrame(frame);
  }, [open, method, error]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const value = (name: string) => String(fields.get(name) ?? '').trim();
    const url = value('url');
    const referer = value('referer') || undefined;
    if (!validHttpUrl(url) || (referer && !validHttpUrl(referer))) {
      setError('invalidUrl');
      return;
    }

    const raw = value('headers');
    const headers = parseManualHeadersText(raw);
    if (raw.split(/\r?\n/).filter((line) => line.trim()).length !== headers.length ||
        headers.some(({ name }) => /\s/.test(name))) {
      setError('invalidHeaders');
      return;
    }
    const contentType = headers.find(({ name }) => name.toLowerCase() === 'content-type')?.value;
    const payload = method === 'POST' ? buildManualPayload(value('body'), contentType) : undefined;
    const result = ManualStreamLaunchSchema.safeParse({ url, method, referer, headers, payload });
    if (!result.success) {
      setError(result.error.issues[0]?.path[0] === 'headers' ? 'invalidHeaders' : 'requestFailed');
      return;
    }
    setError(undefined);
    onLaunch(result.data);
  }

  return (
    <section ref={section}>
      <Button
        variant="ghost"
        aria-expanded={open}
        aria-controls="manual-launcher"
        className="h-12 w-full justify-start gap-2 rounded-none px-4 text-[14px] text-[#F1F3F5] focus-visible:-outline-offset-2"
        onClick={() => setOpen(!open)}
      >
        <IconLink size={17} stroke={1.75} aria-hidden />
        {t(language, 'openManual')}
        <IconChevronDown size={16} stroke={1.75} aria-hidden className={open ? 'ml-auto rotate-180' : 'ml-auto'} />
      </Button>
      <form
        id="manual-launcher"
        hidden={!open}
        className="space-y-3 px-4 pt-1 pb-4 text-[13px] text-[#A2AAB6]"
        autoComplete="off"
        spellCheck={false}
        noValidate
        onSubmit={submit}
        onInput={() => setError(undefined)}
      >
        <div className="flex gap-2">
          <label className="grid gap-1">
            {t(language, 'methodLabel')}
            <Select value={method} onValueChange={(value) => setMethod(value === 'POST' ? 'POST' : 'GET')}>
              <SelectTrigger aria-label={t(language, 'methodLabel')} className="min-w-24 font-mono">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="GET">GET</SelectItem>
                <SelectItem value="POST">POST</SelectItem>
              </SelectContent>
            </Select>
          </label>
          <label className="grid min-w-0 flex-1 gap-1">
            {t(language, 'manualTitle')}
            <Input ref={urlInput} required type="url" name="url" maxLength={MAX_URL_LENGTH} placeholder="https://" className="font-mono" />
          </label>
        </div>
        <label className="grid gap-1">
          Referer
          <Input name="referer" type="url" maxLength={MAX_URL_LENGTH} placeholder={t(language, 'refererPlaceholder')} />
        </label>
        <label className="grid gap-1">
          {t(language, 'customHeaders')}
          <Textarea name="headers" rows={2} className="font-mono" placeholder="Content-Type: application/json" />
        </label>
        <label className="grid gap-1" hidden={method !== 'POST'}>
          {t(language, 'postBody')}
          <Textarea name="body" rows={2} maxLength={65536} className="font-mono" disabled={method !== 'POST'} />
        </label>
        {error && <p role="alert" className="text-[#D29922]">{t(language, error)}</p>}
        <Button className="w-full" type="submit" disabled={busy}>
          <IconPlayerPlay size={16} stroke={1.75} aria-hidden />
          {t(language, 'launchStream')}
        </Button>
      </form>
    </section>
  );
}
