import React, { useState } from 'react';
import { View, TextInput, StyleSheet, ViewStyle } from 'react-native';
import { Colors, Radius } from '../../theme';
import { Icon } from './Icon';
import { useT } from '../../i18n';
import { LIMITS } from '../../utils/inputLimits';

interface SearchBarProps {
  placeholder?: string;
  value?: string;
  onChangeText?: (text: string) => void;
  style?: ViewStyle;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  placeholder,
  value,
  onChangeText,
  style,
}) => {
  const { t } = useT('common');
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.bar, focused && styles.focused, style]}>
      <Icon name="search" size={17} color={Colors.text3} />
      <TextInput
        style={styles.input}
        placeholder={placeholder ?? t('Search…')}
        placeholderTextColor={Colors.text3}
        value={value}
        onChangeText={onChangeText}
        maxLength={LIMITS.search}
        returnKeyType="search"
        autoCapitalize="none"
        autoCorrect={false}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F3EDE4',
    borderRadius: Radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  focused: {
    backgroundColor: Colors.white,
    borderColor: 'rgba(196,149,96,0.35)',
  },
  input: {
    flex: 1,
    fontSize: 13.5,
    color: Colors.text,
    padding: 0,
  },
});
