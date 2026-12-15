import { IconPlayerPlay } from '@tabler/icons-react';
import { useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select';
import { Textarea } from '../../components/ui/textarea';
import { MAX_URL_LENGTH } from '../../shared/constants';
import { buildManualPayload, ManualStreamLaunchSchema, parseManualHeadersText } from '../../shared/messages';
import { validHttpUrl } from '../../shared/redaction';
import { useLabels } from '../labels';
import { changeSource } from '../runtime';

export function ManualForm() {
  const text = useLabels();
  const [method, setMethod] = useState('GET');
  const [credentialsMode, setCredentialsMode] = useState('include');
  const [protocol, setProtocol] = useState('auto');
  const [error, setError] = useState<'invalidUrl' | 'invalidHeaders' | 'requestFailed'>();
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const fields = new FormData(event.currentTarget);
    const field = (name: string) => String(fields.get(name) ?? '').trim();
    const url = validHttpUrl(field('url'));
    const referer = field('referer') || undefined;
    if (!url || (referer && !validHttpUrl(referer))) return setError('invalidUrl');
    const raw = field('headers');
    const headers = parseManualHeadersText(raw);
    if (headers.length !== raw.split(/\r?\n/).filter((line) => line.trim()).length ||
        headers.some(({ name }) => /\s/.test(name))) return setError('invalidHeaders');
    const contentType = headers.find(({ name }) => name.toLowerCase() === 'content-type')?.value;
    const result = ManualStreamLaunchSchema.safeParse({
      url, referer, title: field('title') || undefined, method, headers, credentialsMode,
      protocol: protocol === 'auto' ? undefined : protocol,
      payload: method === 'POST' ? buildManualPayload(field('body'), contentType) : undefined,
    });
    if (!result.success) {
      return setError(result.error.issues[0]?.path[0] === 'headers' ? 'invalidHeaders' : 'requestFailed');
    }
    setPending(true);
    await changeSource(result.data);
    setPending(false);
  }

  return (
    <form
      className="grid gap-3 p-4 text-[#A2AAB6] [&_label]:grid [&_label]:min-w-0 [&_label]:gap-1"
      autoComplete="off" spellCheck={false} noValidate onSubmit={submit} onInput={() => setError(undefined)}
    >
      <label>{text.manualTitle}
        <Input id="manual-url" type="url" name="url" className="font-mono" required maxLength={MAX_URL_LENGTH} placeholder="https://" />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label>{text.methodLabel}
          <Select value={method} onValueChange={setMethod}>
            <SelectTrigger aria-label={text.methodLabel}><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="GET">GET</SelectItem><SelectItem value="POST">POST</SelectItem></SelectContent>
          </Select>
        </label>
        <label>{text.protocol}
          <Select value={protocol} onValueChange={setProtocol}>
            <SelectTrigger aria-label={text.protocol}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">{text.auto}</SelectItem>
              <SelectItem value="hls">HLS</SelectItem><SelectItem value="dash">DASH</SelectItem>
              <SelectItem value="mpegts">MPEG-TS / FLV</SelectItem><SelectItem value="direct">Direct</SelectItem>
            </SelectContent>
          </Select>
        </label>
      </div>
      <label>{text.title}
        <Input name="title" maxLength={200} placeholder={text.optional} />
      </label>
      <label>Referer
        <Input name="referer" type="url" maxLength={MAX_URL_LENGTH} placeholder={text.refererPlaceholder} />
      </label>
      <label>{text.customHeaders}
        <Textarea rows={3} name="headers" className="font-mono" placeholder="Content-Type: application/json" />
      </label>
      {method === 'POST' && <label>{text.postBody}
        <Textarea rows={4} name="body" className="font-mono" maxLength={65536} />
      </label>}
      <label>{text.credentialsLabel}
        <Select value={credentialsMode} onValueChange={setCredentialsMode}>
          <SelectTrigger aria-label={text.credentialsLabel}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="include">{text.credentialsInclude} (include)</SelectItem>
            <SelectItem value="omit">{text.credentialsOmit} (omit)</SelectItem>
          </SelectContent>
        </Select>
      </label>
      {error && <p role="alert" className="text-[#D29922]">{text[error]}</p>}
      <Button type="submit" className="mt-1 h-9 text-[14px]" disabled={pending}>
        <IconPlayerPlay size={17} stroke={1.75} aria-hidden />{text.launchStream}
      </Button>
    </form>
  );
}
