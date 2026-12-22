// VersionFooter.jsx: shows which build of the app is running, from GET /api/version.
import { useEffect, useState } from 'react';

// Loads the version once and shows it as "Version: <version> (<environment>)"
export default function VersionFooter() {
  const [info, setInfo] = useState(null);     // { version, environment } once loaded
  const [failed, setFailed] = useState(false); // true if the request didn't work

  // Fetch the version a single time, when the footer first appears
  useEffect(() => {
    // Asks the backend for its version and stores the answer
    async function loadVersion() {
      try {
        const res = await fetch('/api/version');
        if (!res.ok) throw new Error();
        setInfo(await res.json());
      } catch {
        setFailed(true);
      }
    }
    loadVersion();
  }, []);

  return (
    <footer className="footer">
      Version:{' '}
      {info ? (
        <>
          <strong className="version">{info.version}</strong>{' '}
          <span className="environment">({info.environment})</span>
        </>
      ) : failed ? (
        <span className="version-unknown">unavailable</span>
      ) : (
        '…'
      )}
    </footer>
  );
}
