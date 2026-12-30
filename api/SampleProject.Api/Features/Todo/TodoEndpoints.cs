namespace SampleProject.Api.Features.Todo;

public static class TodoEndpoints
{
    public static IEndpointRouteBuilder MapTodoEndpoints(this IEndpointRouteBuilder app)
    {
        var todos = app.MapGroup("/api/todos").WithTags("Todos");

        todos.MapGet("/", (TodoStore store, Func<DateOnly> today) =>
            Results.Ok(store.GetTopLevel().Select(t => ToResponse(t, store, today))));

        todos.MapGet("/{id:guid}", (Guid id, TodoStore store, Func<DateOnly> today) =>
        {
            var todo = store.GetById(id);
            return todo is null
                ? Results.NotFound()
                : Results.Ok(ToResponse(todo, store, today));
        });

        todos.MapPost("/", (CreateTodoRequest request, TodoStore store, Func<DateOnly> today) =>
        {
            var todo = store.Add(request.Task.Trim(), request.Deadline!.Value, request.Details, parentId: null);
            return Results.Created($"/api/todos/{todo!.Id}", ToResponse(todo, store, today));
        });

        todos.MapPost("/{id:guid}/children", (Guid id, CreateTodoRequest request, TodoStore store, Func<DateOnly> today) =>
        {
            var todo = store.Add(request.Task.Trim(), request.Deadline!.Value, request.Details, parentId: id);
            return todo is null
                ? Results.NotFound()
                : Results.Created($"/api/todos/{todo.Id}", ToResponse(todo, store, today));
        });

        todos.MapPut("/{id:guid}", (Guid id, UpdateTodoRequest request, TodoStore store, Func<DateOnly> today) =>
        {
            var todo = store.Update(id, request.Task.Trim(), request.Deadline!.Value, request.Details);
            return todo is null
                ? Results.NotFound()
                : Results.Ok(ToResponse(todo, store, today));
        });

        todos.MapPatch("/{id:guid}/completed", (Guid id, SetCompletedRequest request, TodoStore store, Func<DateOnly> today) =>
        {
            var todo = store.SetCompleted(id, request.IsCompleted);
            return todo is null
                ? Results.NotFound()
                : Results.Ok(ToResponse(todo, store, today));
        });

        todos.MapDelete("/{id:guid}", (Guid id, TodoStore store) =>
            store.Delete(id) ? Results.NoContent() : Results.NotFound());

        return app;
    }

    private static TodoResponse ToResponse(Todo todo, TodoStore store, Func<DateOnly> today)
    {
        var children = todo.ParentId is null
            ? store.GetChildren(todo.Id).Select(t => ToResponse(t, store, today)).ToList()
            : [];

        return new TodoResponse(
            todo.Id,
            todo.Task,
            todo.Deadline,
            todo.IsCompleted,
            todo.Details,
            todo.ParentId,
            IsOverdue: !todo.IsCompleted && todo.Deadline < today(),
            todo.CreatedAt,
            todo.CompletedAt,
            children);
    }
}
