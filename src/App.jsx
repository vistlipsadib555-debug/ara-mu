import { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';

// Supabaseに接続
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

export default function App() {
  const [memos, setMemos] = useState([]);
  const [text, setText] = useState('');
  const [alarmTime, setAlarmTime] = useState('');
  const [roomId, setRoomId] = useState('');
  const [notifiedIds, setNotifiedIds] = useState([]);

  // 1. URLから部屋ID(?room=xxxx)を取得、なければ新しく作る
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    let room = params.get('room');
    if (!room) {
      room = Math.random().toString(36).substring(2, 10);
      window.history.replaceState(null, '', `?room=${room}`);
    }
    setRoomId(room);
  }, []);

  // 2. 部屋のメモをSupabaseから取得＆リアルタイム同期する
  useEffect(() => {
    if (!roomId) return;

    // 最初のデータ取得
    const fetchMemos = async () => {
      const { data } = await supabase
        .from('memos')
        .select('*')
        .eq('room_id', roomId)
        .order('created_at', { ascending: false });
      if (data) setMemos(data);
    };
    fetchMemos();

    // 誰かが追加・削除したら自動で画面を更新する監視設定
    const channel = supabase
      .channel('realtime-memos')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'memos', filter: `room_id=eq.${roomId}` },
        () => {
          fetchMemos();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomId]);

  // 3. メモを追加する処理（Supabaseに保存）
  const addMemo = async (e) => {
    e.preventDefault();
    if (!text || !roomId) return;

    await supabase.from('memos').insert([
      {
        room_id: roomId,
        text: text,
        alarm_time: alarmTime || null,
      },
    ]);

    setText('');
    setAlarmTime('');
  };

  // 4. メモを削除する処理
  const deleteMemo = async (id) => {
    await supabase.from('memos').delete().eq('id', id);
  };

  // 5. アラーム時刻のチェック（1秒ごと）
  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const day = String(now.getDate()).padStart(2, '0');
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      const currentTimeStr = `${year}-${month}-${day}T${hours}:${minutes}`;

      memos.forEach((memo) => {
        if (memo.alarm_time === currentTimeStr && !notifiedIds.includes(memo.id)) {
          setNotifiedIds((prev) => [...prev, memo.id]);
          alert(`⏰ アラームの時間です！\nメモ: ${memo.text}`);
        }
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [memos, notifiedIds]);

  // LINEで共有URLを送るボタンの処理
  const shareToLine = () => {
    const shareUrl = window.location.href;
    const lineMessage = `共有メモに参加してね！\n${shareUrl}`;
    window.open(`https://line.me{encodeURIComponent(lineMessage)}`, '_blank');
  };

  // URLをコピーする処理
  const copyUrl = () => {
    navigator.clipboard.writeText(window.location.href);
    alert('共有URLをコピーしました！LINEに貼り付けて送れます。');
  };

  return (
    <div style={{ maxWidth: '500px', margin: '30px auto', padding: '20px', fontFamily: 'sans-serif' }}>
      <h1 style={{ fontSize: '22px' }}>⏰ アラーム付き共有メモ</h1>

      {/* 共有エリア */}
      <div style={{ backgroundColor: '#f0f8ff', padding: '12px', borderRadius: '8px', marginBottom: '20px' }}>
        <div style={{ fontSize: '13px', color: '#333', marginBottom: '8px' }}>
          このページのURLを送ると、同じメモをリアルタイムで共有できます。
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            onClick={shareToLine}
            style={{ flex: 1, padding: '10px', backgroundColor: '#06C755', color: 'white', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: 'pointer' }}
          >
            LINEで送る
          </button>
          <button
            onClick={copyUrl}
            style={{ padding: '10px', backgroundColor: '#555', color: 'white', border: 'none', borderRadius: '5px', cursor: 'pointer' }}
          >
            URLコピー
          </button>
        </div>
      </div>

      {/* 入力フォーム */}
      <form onSubmit={addMemo} style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '25px' }}>
        <input
          type="text"
          placeholder="メモを入力..."
          value={text}
          onChange={(e) => setText(e.target.value)}
          style={{ padding: '10px', fontSize: '16px', borderRadius: '5px', border: '1px solid #ccc' }}
        />
        <label style={{ fontSize: '14px', color: '#555' }}>
          アラーム日時（任意）：
          <input
            type="datetime-local"
            value={alarmTime}
            onChange={(e) => setAlarmTime(e.target.value)}
            style={{ marginLeft: '10px', padding: '5px' }}
          />
        </label>
        <button type="submit" style={{ padding: '12px', fontSize: '16px', backgroundColor: '#007bff', color: 'white', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: 'pointer' }}>
          メモを追加
        </button>
      </form>

      {/* メモ一覧 */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {memos.map((memo) => (
          <div key={memo.id} style={{ border: '1px solid #ddd', padding: '15px', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '17px', fontWeight: 'bold' }}>{memo.text}</div>
              {memo.alarm_time && (
                <div style={{ fontSize: '13px', color: '#d9534f', marginTop: '5px' }}>
                  ⏰ {memo.alarm_time.replace('T', ' ')}
                </div>
              )}
            </div>
            <button onClick={() => deleteMemo(memo.id)} style={{ backgroundColor: '#ff4d4d', color: 'white', border: 'none', padding: '6px 12px', borderRadius: '5px', cursor: 'pointer' }}>
              削除
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
