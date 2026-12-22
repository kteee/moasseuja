import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { CardNotifications, WATCHED_PACKAGES } from '@/features/card-notifications/native';
import { parseNotification } from '@/features/card-notifications/parse';
import { useCurrent } from '@/features/household/use-current';
import { toDateString, toTimeString } from '@/lib/format';
import { supabase } from '@/lib/supabase';

let running = false;

/**
 * 폰이 모아 둔 결제 알림을 읽어 장부에 올리고, 올린 것은 폰에서 지운다.
 * 올라가는 것은 해석한 결과(금액·가맹점·날짜)뿐이고 알림 원문은 폰 밖으로 나가지 않는다.
 */
async function upload(householdId: string, userId: string): Promise<number> {
  if (!CardNotifications || running) return 0;
  running = true;
  try {
    const captured = await CardNotifications.getCaptured();
    if (captured.length === 0) return 0;

    const rows = captured.flatMap((c) => {
      const parsed = parseNotification(c.title, c.body);
      if (!parsed) return [];
      return [
        {
          household_id: householdId,
          created_by: userId,
          kind: parsed.kind,
          amount: parsed.amount,
          occurred_on: toDateString(new Date(c.postedAt)),
          occurred_time: toTimeString(new Date(c.postedAt)),
          merchant: parsed.merchant,
          memo: parsed.memo,
          source: 'notification',
          // 알림으로 들어온 건 전부 "알림 내역"에 쌓아 두고, 사용자가 확인하고 등록해야 가계부에 들어간다
          status: 'pending',
          // 같은 알림을 두 번 올려도 DB 가 한 번만 받는다.
          source_key: `${userId}:${c.packageName}:${c.postedAt}`,
        },
      ];
    });

    if (rows.length > 0) {
      const { error } = await supabase
        .from('transactions')
        .upsert(rows, { onConflict: 'household_id,source_key', ignoreDuplicates: true });
      // 실패하면 폰에 그대로 두고 다음에 다시 시도한다.
      if (error) throw error;
    }

    await CardNotifications.remove(captured.map((c) => c.id));
    return rows.length;
  } finally {
    running = false;
  }
}

/** 앱을 켤 때와 앞으로 돌아올 때마다 알림을 올린다. 화면에는 아무것도 그리지 않는다. */
export function NotificationSync() {
  const current = useCurrent();
  const queryClient = useQueryClient();
  const householdId = current.status === 'ready' ? current.household.id : null;
  const userId = current.status === 'ready' ? current.session.user.id : null;

  useEffect(() => {
    if (!CardNotifications || !householdId || !userId) return;
    CardNotifications.setWatchedPackages(WATCHED_PACKAGES);

    const run = () =>
      upload(householdId, userId)
        .then((count) => {
          if (count > 0) queryClient.invalidateQueries({ queryKey: ['transactions', householdId] });
        })
        .catch((e: Error) => {
          if (__DEV__) console.log('[card-notifications]', e.message);
        });

    run();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') run();
    });
    return () => sub.remove();
  }, [householdId, userId, queryClient]);

  return null;
}
