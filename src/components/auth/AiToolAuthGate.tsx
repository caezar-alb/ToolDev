import React from 'react';

interface AiToolAuthGateProps {
  toolName?: string;
  toolDescription?: string;
  children: React.ReactNode;
}

/** AI tools stay editable before login; generation is gated by the action and API. */
export const AiToolAuthGate: React.FC<AiToolAuthGateProps> = ({ children }) => <>{children}</>;
