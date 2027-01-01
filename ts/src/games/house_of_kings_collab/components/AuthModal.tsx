import React from 'react';
import { LandingPage } from './LandingPage';

interface AuthModalProps {
  onSignedIn?: () => void;
  onGuest?: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ onGuest }) => {
  return <LandingPage onGuest={onGuest} />;
};

