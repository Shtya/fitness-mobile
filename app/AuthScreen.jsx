import React from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';
import SignInFlow from '../components/auth/SignInFlow';
import { EMAIL_RE } from '../components/auth/AuthStage';

/** Sign-in opened on the password step, for a link that already carries the email. */
export default function AuthScreen() {
  const { email } = useLocalSearchParams();
  const value = String(Array.isArray(email) ? email[0] : email || '').trim();
  if (!EMAIL_RE.test(value)) return <Redirect href="/TenantDiscoveryScreen" />;
  return <SignInFlow key={value} startEmail={value} />;
}
