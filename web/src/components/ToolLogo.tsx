import type { ToolId } from '../types';

interface ToolLogoProps {
  tool: ToolId;
  size?: number;
}

/**
 * Crisp official-style geometric SVG marks for all 5 supported AI coding tools.
 */
export function ToolLogo({ tool, size = 22 }: ToolLogoProps) {
  switch (tool) {
    case 'antigravity':
      // Antigravity: stylized ascending 'A' orbital apex mark
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M12 3L4.5 20h3.1l1.7-4h5.4l1.7 4h3.1L12 3zm0 5.3l1.9 4.7h-3.8L12 8.3z"
            fill="#f5eff0"
          />
          <path
            d="M6.2 14.4c3.6-2.4 8-2.4 11.6 0"
            stroke="#f03854"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'codex':
      // OpenAI / Codex: clean interlocking hexagonal knot
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M12 3.2a4.4 4.4 0 0 1 4.1 2.8 4.4 4.4 0 0 1 3.7 6.3 4.4 4.4 0 0 1-1.9 6.1 4.4 4.4 0 0 1-5.9 2.4 4.4 4.4 0 0 1-4.1-2.8 4.4 4.4 0 0 1-3.7-6.3 4.4 4.4 0 0 1 1.9-6.1A4.4 4.4 0 0 1 12 3.2z"
            stroke="#f5eff0"
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
          <polygon
            points="12,8.2 15.3,10.1 15.3,13.9 12,15.8 8.7,13.9 8.7,10.1"
            stroke="#f5eff0"
            strokeWidth="1.5"
            fill="none"
          />
        </svg>
      );

    case 'claude-code':
      // Anthropic / Claude Code: crisp sunburst / starburst rays
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <g stroke="#e89268" strokeWidth="1.8" strokeLinecap="round">
            <line x1="12" y1="3" x2="12" y2="21" />
            <line x1="3" y1="12" x2="21" y2="12" />
            <line x1="5.6" y1="5.6" x2="18.4" y2="18.4" />
            <line x1="18.4" y1="5.6" x2="5.6" y2="18.4" />
          </g>
          <circle cx="12" cy="12" r="2.2" fill="#110e11" />
        </svg>
      );

    case 'gemini-cli':
      // Gemini: 4-point concave diamond spark
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M12 2.5C12.9 7.8 16.2 11.1 21.5 12c-5.3.9-8.6 4.2-9.5 9.5-.9-5.3-4.2-8.6-9.5-9.5 5.3-.9 8.6-4.2 9.5-9.5z"
            fill="#8cb4ff"
          />
        </svg>
      );

    case 'cursor':
      // Cursor: crisp isometric cube + pointer facet
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M12 2.5L20 7.2v9.6L12 21.5 4 16.8V7.2L12 2.5z"
            stroke="#f5eff0"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M12 2.5v9.5m0 0l8-4.8m-8 4.8L4 7.2m8 4.8v9.5"
            stroke="#a8999d"
            strokeWidth="1.3"
          />
          <path
            d="M12 12l8-4.8v9.6L12 21.5V12z"
            fill="rgba(245,239,240,0.16)"
          />
        </svg>
      );
  }
}
