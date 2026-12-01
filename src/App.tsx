import { brand } from './config/brand';
import { faq } from './config/faq';
import { Faq } from './components/Faq';
import { Header } from './components/Header';
import { Studio } from './components/Studio';
import './styles/global.css';
import './App.css';

if (typeof document !== 'undefined') document.title = brand.productName;

export default function App() {
  return (
    <div className="page">
      <a className="skip-link" href="#herramienta">
        Saltar a la herramienta
      </a>
      <Header />
      <main className="main">
        <section id="herramienta" className="tool-wrap" aria-labelledby="tool-title" tabIndex={-1}>
          <h1 id="tool-title" className="page-title">
            {brand.headline}
          </h1>
          <Studio />
        </section>
        <Faq items={faq} />
      </main>
    </div>
  );
}
