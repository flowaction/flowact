'use client';
import { Button } from 'flowact/react';
import { useState } from 'react';

export function Counter() {
  const [count, setCount] = useState(0);
  return <Button onPress={() => setCount(count + 1)}>{`Pressed ${count}`}</Button>;
}
