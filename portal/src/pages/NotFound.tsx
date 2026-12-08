import { Link } from 'react-router-dom';
export default function NotFound() {
  return <div className="grid min-h-screen place-items-center p-6 text-center"><div><h1 className="font-head text-3xl font-extrabold">Page not found</h1>
    <Link className="mt-3 inline-block font-semibold text-navy underline" to="/">Go to my dashboard</Link></div></div>;
}
