import React from 'react';
import { Text, StyleSheet } from 'react-native';
import { Colors } from '../../theme';
import { charCount, nearLimit } from '../../utils/inputLimits';

/** "n/max" under a long text input; shown only when the text is within 20% of the limit. */
export const CharCount: React.FC<{ value: string; max: number }> = ({ value, max }) => {
  const n = charCount(value);
  if (!nearLimit(n, max)) return null;
  return <Text style={[styles.txt, n >= max && styles.full]}>{n}/{max}</Text>;
};

const styles = StyleSheet.create({
  txt: { alignSelf: 'flex-end', fontSize: 11, color: Colors.text3, marginTop: 4 },
  full: { color: Colors.danger },
});
