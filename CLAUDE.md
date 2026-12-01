# Project Manager – code app (Power Apps)

Wewnętrzna aplikacja zespołu do zarządzania projektami dla klientów i projektami wewnętrznymi.
Stack: React + TypeScript + Vite, Power Apps code app, dane w Dataverse (środowisko testowe).

## Zasady pracy
- Budujemy małymi krokami. Najpierw plan w 3–5 punktach i lista plików do zmiany, potem kod. Rób tylko to, o co proszę.
- Nie edytuj plików w src/generated/ ani .power/. Nie zmieniaj schematu Dataverse.
- Nie uruchamiaj poleceń `pa` (CLI Power Apps) – z VPN nie łączą się z Power Platform. Jeśli są potrzebne, napisz, które mam wykonać sama.
- Nie loguj się do Power Apps Player i nie włączaj Computer Use.
- Używaj ścieżek względnych od katalogu projektu (np. src/data/projects.ts), nigdy pełnych ścieżek C:\...
- Weryfikacja po każdej zmianie: npm run build, npm run lint, npm test. Na koniec podsumowanie po polsku, prostym językiem, i lista kroków do mojego ręcznego testu (maks. 6) na rekordach z nazwą zaczynającą się od TEST.
- power.config.json nie trafia do gita (jest w .gitignore).

## Struktura kodu
- src/config/dataverse.ts – entity sety, nazwy nawigacji lookupów, etykiety i wartości Choice, stałe (np. liczba dni). Liczb opcji nie wpisuj w komponentach.
- src/data/ – logika, zapytania, walidacja i reguły biznesowe (bez Reacta). Do każdej nowej reguły dopisz test w tests/.
- src/components/ – tylko wyświetlanie i zbieranie danych.
- Lookupy zapisujemy przez `<nawigacja>@odata.bind: /<entitySet>(<guid>)`.
- Choice zwracają liczby (np. 707970000) – etykiety bierz z config.

## Język interfejsu
- Interfejs: angielski (spójnie z obecnymi ekranami). Podsumowania dla mnie: po polsku.

## Model danych (tabele dredz_*)
- Osoby: systemowa tabela User (systemusers). Do wyboru tylko aktywni użytkownicy z dostępem Read-Write: `isdisabled eq false and accessmode eq 0`. Lookupy osób bindują do `/systemusers(<id>)`. Nie twórz i nie zarządzaj rekordami PersonUser – ta tabela jest wycofywana.
- Project (dredz_project1): nazwa, rodzaj (Klient/Wewnętrzny), klient (wymagany tylko dla rodzaju Klient), główny produkt, etap, odpowiedzialny (wymagany), wartość + waluta (bez domyślnej waluty), daty, ostatnia aktywność, przypięty, pomysł źródłowy.
  - Etap Zakończony/Utracony = dezaktywacja (statecode 1) i archiwum. Przywrócenie = aktywacja i otwarty etap.
- Task (dredz_task1): nazwa, projekt (wymagany), wykonawca, zlecający (domyślnie zalogowana osoba), termin, status, priorytet, szacowane godziny, opis.
  - Każde utworzenie, edycja, zmiana statusu lub usunięcie zadania ustawia ostatnią aktywność projektu na dzisiaj.
- Client, Product – słowniki. Ukrywanie (dezaktywacja) zamiast usuwania, blokada duplikatów nazw.
- Idea, Activity, TaskTemplate – istnieją w Dataverse, na razie nieużywane w aplikacji. Nie dodawaj ich bez mojej prośby.

## Założenia produktowe
- Prosto i szybko: kilka kliknięć, listy wyboru zamiast wpisywania.
- Domyślnie tylko aktywne rekordy.
- Aktualna osoba rozpoznawana automatycznie (kontekst SDK → systemuser), ręczny wybór jako zapasowy.
- Sukces = zespół korzysta z aplikacji co tydzień, a nie liczba funkcji.
- AI (one pager, czat) dopiero po gotowym rdzeniu.