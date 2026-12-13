import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Circle, G } from 'react-native-svg';
import path from 'node:path';
import { useSharedValue } from 'react-native-reanimated';

// Native animation runtimes are unavailable in the renderer; evaluate the settled projection.
// Browser checks exercise the real moving cube, shadow and controller result.
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { createAnimatedComponent: (component: unknown) => component },
  useSharedValue: (value: unknown) => ({ value }),
  useDerivedValue: (calculate: () => unknown) => ({ value: calculate() }),
  useAnimatedProps: (calculate: () => unknown) => calculate(),
}));

// Exercise the installed artifact produced by the canonical game builder.
const { DiceModel } = require(path.join(path.dirname(require.resolve('@mathvisionkid/training-games')), '../games/race-to-finish/components/DiceModel'));

function SettledDice({ value }: { value: number }) {
  const elapsed = useSharedValue(0);
  return <DiceModel value={value} elapsed={elapsed} reduced />;
}

test.each([1, 2, 3, 4, 5, 6])('the main face renders exactly %i recessed pips', value => {
  let view: TestRenderer.ReactTestRenderer;
  act(() => { view = TestRenderer.create(<SettledDice value={value} />); });
  const face = view!.root.findAllByType(G).find(node => node.props.testID === `dice-face-${value}`)!;
  expect(face).toBeDefined();
  expect(face.props.animatedProps.opacity).toBe(1);
  expect(face.findAllByType(Circle).filter(node => Number(node.props.r) === 7.5)).toHaveLength(value);
  act(() => view!.unmount());
});
