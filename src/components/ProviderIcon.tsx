import { ProviderId } from '../types';

interface ProviderIconProps {
  providerId: ProviderId | string;
  className?: string;
}

export function ProviderIcon({ providerId, className = 'w-4 h-4' }: ProviderIconProps) {
  switch (providerId) {
    case 'gemini':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 2.5C12.7 7.8 16.2 11.3 21.5 12C16.2 12.7 12.7 16.2 12 21.5C11.3 16.2 7.8 12.7 2.5 12C7.8 11.3 11.3 7.8 12 2.5Z"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'claude':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 3V21M3 12H21M5.6 5.6L18.4 18.4M18.4 5.6L5.6 18.4"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'chatgpt':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.25" stroke="currentColor" strokeWidth="1.65" />
          <path
            d="M8.5 10.2C9.3 8.6 11.2 7.9 12.9 8.5C14.7 9.1 15.7 10.9 15.2 12.8C14.7 14.6 12.9 15.8 11 15.5C9.4 15.2 8.2 13.8 8.3 12.1"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'deepseek':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4 13.5C6.5 9.5 10 8 14.5 9.5C17 10.3 18.8 9.2 20 7.5C19.5 12.5 16.5 16.5 11.5 16.5C8 16.5 5.5 15.2 4 13.5Z"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <circle cx="14" cy="12" r="1" fill="currentColor" />
        </svg>
      );
    case 'grok':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.25" stroke="currentColor" strokeWidth="1.65" />
          <path d="M6.5 17.5L17.5 6.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      );
    case 'perplexity':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 3V21M6 7L12 12L18 7M6 7V15L12 20L18 15V7M6 12H18"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'qwen':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polygon
            points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="2.75" stroke="currentColor" strokeWidth="1.65" />
        </svg>
      );
    case 'kimi':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M15.5 4.2A8 8 0 1 0 19.8 15.5A6.4 6.4 0 0 1 15.5 4.2Z"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'mistral':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4.5 18.5V6.5L12 13L19.5 6.5V18.5"
            stroke="currentColor"
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'copilot':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M6.5 15.5C6.5 9.5 9.5 6 12 6C14.5 6 17.5 9.5 17.5 15.5C15.5 17.5 8.5 17.5 6.5 15.5Z"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
          <path d="M9 12.5H15" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
        </svg>
      );
    case 'meta_ai':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="7.5" stroke="currentColor" strokeWidth="2.2" />
        </svg>
      );
    case 'meta_muse':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4 12C4 8.7 6.7 6 9.5 6C12.2 6 13.8 10 14.5 12C15.2 14 16.8 18 19.5 18C20.3 18 21 17.3 21 16.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M4 12C4 15.3 6.7 18 9.5 18C12.2 18 13.8 14 14.5 12C15.2 10 16.8 6 19.5 6"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.25" stroke="currentColor" strokeWidth="1.65" />
          <path
            d="M3.75 12H20.25M12 3.75C14.3 6.2 15.4 9.1 15.4 12C15.4 14.9 14.3 17.8 12 20.25C9.7 17.8 8.6 14.9 8.6 12C8.6 9.1 9.7 6.2 12 3.75Z"
            stroke="currentColor"
            strokeWidth="1.5"
          />
        </svg>
      );
  }
}
