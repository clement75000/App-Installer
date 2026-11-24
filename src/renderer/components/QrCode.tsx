import { makeStyles, tokens } from '@fluentui/react-components';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { qrColors } from '../theme.ts';

const useStyles = makeStyles({
  image: { width: '128px', height: '128px', borderRadius: tokens.borderRadiusMedium },
});

export function QrCode({ value, label }: { value: string; label: string }) {
  const styles = useStyles();
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    let cancelled = false;
    void QRCode.toDataURL(value, { margin: 2, width: 320, color: qrColors }).then((data) => {
      if (!cancelled) setSrc(data);
    });
    return () => {
      cancelled = true;
    };
  }, [value]);
  return src ? <img className={styles.image} src={src} alt={label} /> : null;
}
