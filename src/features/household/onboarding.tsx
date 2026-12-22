import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { Spacing } from '@/constants/theme';
import { useCreateHousehold, useJoinHousehold } from '@/features/household/api';

/** 로그인은 했지만 아직 가구가 없는 사람에게 보이는 화면. 새로 만들거나 초대 코드로 들어간다. */
export function HouseholdOnboarding({ userId }: { userId: string }) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const create = useCreateHousehold(userId);
  const join = useJoinHousehold(userId);

  const busy = create.isPending || join.isPending;
  const error = create.error ?? join.error;
  // 처음엔 버튼 두 개만. 누르면 그 칸만 펼친다.
  const [mode, setMode] = useState<'create' | 'join' | null>(null);
  const back = () => {
    create.reset();
    join.reset();
    setMode(null);
  };

  return (
    <View style={styles.container}>
      {mode === null && (
        <View style={styles.section}>
          <Button label="새 가계부 만들기" onPress={() => setMode('create')} />
          <Button
            label="기존 가계부 참여하기"
            variant="secondary"
            onPress={() => setMode('join')}
          />
        </View>
      )}

      {mode === 'create' && (
        <View style={styles.section}>
          <ThemedText type="small">새 가계부 만들기</ThemedText>
          <TextField
            value={name}
            onChangeText={setName}
            placeholder="가계부 이름 (예: 우리집)"
            maxLength={30}
            editable={!busy}
          />
          <Button
            label="만들기"
            disabled={busy || name.trim().length === 0}
            onPress={() => create.mutate(name)}
          />
          <Button label="뒤로" variant="secondary" disabled={busy} onPress={back} />
        </View>
      )}

      {mode === 'join' && (
        <View style={styles.section}>
          <ThemedText type="small">기존 가계부 참여하기</ThemedText>
          <TextField
            value={code}
            onChangeText={setCode}
            placeholder="초대 코드 8자리"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={8}
            editable={!busy}
          />
          <Button
            label="참여하기"
            disabled={busy || code.trim().length < 8}
            onPress={() => join.mutate(code)}
          />
          <Button label="뒤로" variant="secondary" disabled={busy} onPress={back} />
        </View>
      )}

      {error && (
        <ThemedText type="small" style={styles.error}>
          {error.message}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'stretch',
    gap: Spacing.five,
  },
  section: {
    gap: Spacing.two,
  },
  error: {
    textAlign: 'center',
    color: '#D93025',
  },
});
