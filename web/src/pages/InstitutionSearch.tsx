import { useSearchParams } from "react-router";
import { filtersFrom, searchParamsOf, type SearchFilters } from "../api/search";
import { SearchForm } from "../components/search/SearchForm";
import { SearchResults } from "../components/search/SearchResults";
import { useInstitutionSearch } from "../hooks/useInstitutionSearch";

export function InstitutionSearch() {
  // The filters live in the URL, so going back from an institution keeps the same search.
  const [params, setParams] = useSearchParams();
  const filters = filtersFrom(params);
  const search = useInstitutionSearch(filters);

  function applyFilters(next: SearchFilters) {
    setParams(searchParamsOf(next), { replace: true });
  }

  return (
    <section className="space-y-4">
      <header>
        <h1 className="text-2xl font-semibold">Buscar instituições</h1>
        <p className="text-slate-600">Instituições perto do CEP do seu perfil.</p>
      </header>
      <SearchForm filters={filters} onChange={applyFilters} />
      <SearchResults search={search} filters={filters} />
    </section>
  );
}
