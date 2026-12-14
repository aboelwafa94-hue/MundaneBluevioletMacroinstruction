import { Globe2, MessageSquareText } from 'lucide-react';
import { SiAnthropic, SiGooglegemini } from 'react-icons/si';
import type { AiAssistantIcon } from '@/lib/ai-assistant-sites';

export function AiAssistantSiteIcon({ icon, className = 'size-5' }: { icon: AiAssistantIcon; className?: string }) {
  if (icon === 'gemini') return <SiGooglegemini className={className} aria-hidden="true" />;
  if (icon === 'claude') return <SiAnthropic className={className} aria-hidden="true" />;
  if (icon === 'chatgpt') return <MessageSquareText className={className} aria-hidden="true" />;
  return <Globe2 className={className} aria-hidden="true" />;
}
