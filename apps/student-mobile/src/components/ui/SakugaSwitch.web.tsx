import React, { useEffect, useRef, useState } from 'react';
import { Switch, type SwitchProps } from 'react-native';
import { loadSakuga } from './sakugaControls.web';

type ToggleElement = HTMLElement & { checked: boolean };

export function SakugaSwitch(props: SwitchProps) {
  const [ready, setReady] = useState(false);
  const ref = useRef<ToggleElement>(null);
  const { value, disabled, accessibilityLabel, accessibilityHint, onValueChange } = props;
  useEffect(() => {
    let mounted = true;
    void loadSakuga('toggle').then(() => { if (mounted) setReady(true); }).catch(() => {});
    return () => { mounted = false; };
  }, []);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const change = () => onValueChange?.(element.checked);
    element.addEventListener('change', change);
    if (accessibilityHint) element.shadowRoot?.querySelector('button')?.setAttribute('aria-description', accessibilityHint);
    return () => element.removeEventListener('change', change);
  }, [accessibilityHint, onValueChange, ready]);
  if (!ready) return <Switch {...props} />;
  return <span className="mv-sakuga-toggle">{React.createElement('sakuga-toggle', {
    ref, checked: Boolean(value), disabled: Boolean(disabled), label: accessibilityLabel,
  })}</span>;
}
