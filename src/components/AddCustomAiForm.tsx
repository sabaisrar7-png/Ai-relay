import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { validateCustomAiInput } from '../utils/relayEngine';

interface AddCustomAiFormProps {
  onAdd: (name: string, url: string, host: string) => void;
  onCancel?: () => void;
  compact?: boolean;
}

export function AddCustomAiForm({
  onAdd,
  onCancel,
  compact = false,
}: AddCustomAiFormProps) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const check = validateCustomAiInput(name, url);
    if (!check.valid || !check.normalizedUrl || !check.host) {
      setError(check.error ?? 'Enter a valid AI name and URL.');
      return;
    }
    onAdd(name.trim(), check.normalizedUrl, check.host);
    setName('');
    setUrl('');
    setError(null);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={`rounded-xl bg-[#0D0D10] border border-[#282832] ${
        compact ? 'p-3 space-y-2' : 'p-4 space-y-3'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-white">Add Custom AI</span>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel adding custom AI"
            className="text-[#71717A] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className={`grid gap-2 ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
        <input
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Name (e.g., You.com)"
          aria-label="Custom AI name"
          className="h-9 rounded-lg bg-[#17171D] border border-[#282832] px-3 text-xs text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#E53935]"
        />
        <input
          type="text"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="URL (e.g., https://you.com)"
          aria-label="Custom AI URL"
          className="h-9 rounded-lg bg-[#17171D] border border-[#282832] px-3 text-xs font-mono text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#E53935]"
        />
      </div>

      {error && (
        <p className="text-xs text-red-400" role="alert">
          {error}
        </p>
      )}

      <button
        type="submit"
        className="w-full inline-flex items-center justify-center gap-1.5 h-9 rounded-lg bg-[#E53935] text-xs font-semibold text-white hover:bg-[#EF5350] transition-colors cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Add Custom AI</span>
      </button>
    </form>
  );
}
