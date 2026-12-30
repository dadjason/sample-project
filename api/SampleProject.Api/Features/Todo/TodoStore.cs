namespace SampleProject.Api.Features.Todo;

/// <summary>
/// Thread-safe, in-memory store for todos. All reads and writes are serialized
/// through a single lock so the parent/child completion cascades stay atomic.
/// </summary>
public sealed class TodoStore
{
    private readonly object _gate = new();
    private readonly Dictionary<Guid, Todo> _todos = new();
    private readonly Func<DateTimeOffset> _now;

    public TodoStore(Func<DateTimeOffset>? now = null)
    {
        _now = now ?? (() => DateTimeOffset.UtcNow);
    }

    /// <summary>All top-level todos, oldest first, each with its children.</summary>
    public IReadOnlyList<Todo> GetTopLevel()
    {
        lock (_gate)
        {
            return _todos.Values
                .Where(t => t.ParentId is null)
                .OrderBy(t => t.CreatedAt)
                .ThenBy(t => t.Id)
                .Select(t => Snapshot(t))
                .ToList();
        }
    }

    /// <summary>Children of a parent, oldest first.</summary>
    public IReadOnlyList<Todo> GetChildren(Guid parentId)
    {
        lock (_gate)
        {
            return _todos.Values
                .Where(t => t.ParentId == parentId)
                .OrderBy(t => t.CreatedAt)
                .ThenBy(t => t.Id)
                .Select(t => Snapshot(t))
                .ToList();
        }
    }

    public Todo? GetById(Guid id)
    {
        lock (_gate)
        {
            return _todos.TryGetValue(id, out var todo) ? Snapshot(todo) : null;
        }
    }

    /// <summary>
    /// Creates a top-level todo, or a child when <paramref name="parentId"/> is given.
    /// Returns <c>null</c> when the parent does not exist or is itself a child
    /// (depth is capped at two levels).
    /// </summary>
    public Todo? Add(string task, DateOnly deadline, string? details, Guid? parentId)
    {
        lock (_gate)
        {
            Todo? parent = null;
            if (parentId is { } parentIdValue)
            {
                // Both failures surface as 404 from the endpoint. If distinguishing
                // them becomes important, the "parent is itself a child" case could
                // return 409 Conflict, 422 Unprocessable Content, or 400 Bad Request
                // instead; for this app, a single 404 is sufficient.
                if (!_todos.TryGetValue(parentIdValue, out parent) || parent.ParentId is not null)
                {
                    return null;
                }
            }

            var todo = new Todo
            {
                Id = Guid.NewGuid(),
                Task = task,
                Deadline = deadline,
                Details = details,
                ParentId = parentId,
                CreatedAt = _now(),
            };
            _todos.Add(todo.Id, todo);

            // A new child is incomplete, so a completed parent no longer has
            // all children completed: reopen the parent (flip only, never
            // cascade back down to the existing children).
            if (parent?.IsCompleted == true)
            {
                ApplyCompletion(parent, false, cascadeToChildren: false);
            }

            return Snapshot(todo);
        }
    }

    /// <summary>
    /// Updates task, deadline, and details. Returns <c>null</c> when the todo
    /// does not exist. Completion state is changed only via <see cref="SetCompleted"/>.
    /// </summary>
    public Todo? Update(Guid id, string task, DateOnly deadline, string? details)
    {
        lock (_gate)
        {
            if (!_todos.TryGetValue(id, out var todo))
            {
                return null;
            }

            todo.Task = task;
            todo.Deadline = deadline;
            todo.Details = details;
            return Snapshot(todo);
        }
    }

    /// <summary>
    /// Sets the completion state, cascading in both directions:
    /// completing a parent completes all of its children, and completing a
    /// child completes its parent once every sibling is completed.
    /// Uncompleting a parent uncompletes its children; uncompleting a child
    /// uncompletes its parent. Returns <c>null</c> when the todo does not exist.
    /// </summary>
    public Todo? SetCompleted(Guid id, bool isCompleted)
    {
        lock (_gate)
        {
            if (!_todos.TryGetValue(id, out var todo))
            {
                return null;
            }

            ApplyCompletion(todo, isCompleted, cascadeToChildren: true);

            if (todo.ParentId is { } parentId && _todos.TryGetValue(parentId, out var parent))
            {
                // Flip the parent only; never cascade back down to siblings.
                if (isCompleted && ChildrenOf(parentId).All(c => c.IsCompleted))
                {
                    ApplyCompletion(parent, true, cascadeToChildren: false);
                }
                else if (!isCompleted && parent.IsCompleted)
                {
                    ApplyCompletion(parent, false, cascadeToChildren: false);
                }
            }

            return Snapshot(todo);
        }
    }

    /// <summary>
    /// Deletes a todo. Deleting a parent deletes its children too.
    /// Returns <c>false</c> when the todo does not exist.
    /// </summary>
    public bool Delete(Guid id)
    {
        lock (_gate)
        {
            if (!_todos.Remove(id))
            {
                return false;
            }

            foreach (var childId in ChildrenOf(id).Select(c => c.Id).ToList())
            {
                _todos.Remove(childId);
            }

            return true;
        }
    }

    private IEnumerable<Todo> ChildrenOf(Guid parentId) =>
        _todos.Values.Where(t => t.ParentId == parentId);

    private void ApplyCompletion(Todo todo, bool isCompleted, bool cascadeToChildren)
    {
        if (todo.IsCompleted == isCompleted)
        {
            return;
        }

        todo.IsCompleted = isCompleted;
        todo.CompletedAt = isCompleted ? _now() : null;

        if (cascadeToChildren && todo.ParentId is null)
        {
            foreach (var child in ChildrenOf(todo.Id))
            {
                ApplyCompletion(child, isCompleted, cascadeToChildren: false);
            }
        }
    }

    // Callers get detached copies so they cannot mutate store state.
    private static Todo Snapshot(Todo todo) => new()
    {
        Id = todo.Id,
        Task = todo.Task,
        Deadline = todo.Deadline,
        IsCompleted = todo.IsCompleted,
        Details = todo.Details,
        ParentId = todo.ParentId,
        CreatedAt = todo.CreatedAt,
        CompletedAt = todo.CompletedAt,
    };
}
