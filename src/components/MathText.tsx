import React, { useMemo } from 'react';
import { renderTextWithMathToHtml } from '../utils/mathAndMedia';

interface MathTextProps {
  text: string;
  className?: string;
  inline?: boolean;
}

export const MathText: React.FC<MathTextProps> = ({ text, className = '', inline = false }) => {
  const renderedHtml = useMemo(() => renderTextWithMathToHtml(text || ''), [text]);

  if (!text) return null;

  if (inline) {
    return (
      <span
        className={className}
        dangerouslySetInnerHTML={{ __html: renderedHtml }}
      />
    );
  }

  return (
    <div
      className={className}
      dangerouslySetInnerHTML={{ __html: renderedHtml }}
    />
  );
};
