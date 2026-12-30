import TodoList from "./features/todo/TodoList";

export default function App() {
    return (
        <>
            <header className="sticky top-0 z-50 bg-white shadow-sm">
                <div className="mx-auto flex max-w-2xl items-center px-6 py-3">
                    <h1 className="text-navy-900 text-2xl font-bold">Todos</h1>
                </div>
            </header>
            <main className="mx-auto max-w-2xl p-6">
                <TodoList />
            </main>
        </>
    );
}
