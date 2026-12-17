import type { PropsWithChildren } from 'react';
import { Modal } from 'react-native';

export function GameInterruption({ children }: PropsWithChildren) {
  return <Modal visible transparent animationType="none" onRequestClose={() => {}}>{children}</Modal>;
}
