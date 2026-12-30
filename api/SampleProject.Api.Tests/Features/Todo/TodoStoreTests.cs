using SampleProject.Api.Features.Todo;
using TodoEntity = SampleProject.Api.Features.Todo.Todo;

namespace SampleProject.Api.Tests.Features.Todo;

public class TodoStoreTests
{
    private static readonly DateOnly Deadline = new(2026, 12, 31);

    private static TodoStore CreateStore() => new(() => new DateTimeOffset(2026, 12, 30, 9, 0, 0, TimeSpan.Zero));

    private static TodoEntity AddParent(TodoStore store, string task = "Parent") =>
        store.Add(task, Deadline, details: null, parentId: null)!;

    private static TodoEntity AddChild(TodoStore store, Guid parentId, string task = "Child") =>
        store.Add(task, Deadline, details: null, parentId: parentId)!;

    [Fact]
    public void Add_TopLevel_ReturnsTodoWithNoParent()
    {
        var store = CreateStore();

        // Act
        var todo = AddParent(store);

        // Assert
        Assert.Null(todo.ParentId);
        Assert.False(todo.IsCompleted);
        Assert.Null(todo.CompletedAt);
        Assert.Single(store.GetTopLevel());
    }

    [Fact]
    public void Add_ChildToMissingParent_ReturnsNull()
    {
        var store = CreateStore();

        // Act
        var todo = store.Add("Child", Deadline, null, Guid.NewGuid());

        // Assert
        Assert.Null(todo);
    }

    [Fact]
    public void Add_ChildToChild_ReturnsNull()
    {
        var store = CreateStore();
        var parent = AddParent(store);
        var child = AddChild(store, parent.Id);

        // Act
        var grandchild = store.Add("Grandchild", Deadline, null, child.Id);

        // Assert
        Assert.Null(grandchild);
        Assert.Empty(store.GetChildren(child.Id));
    }

    [Fact]
    public void Add_ChildToCompletedParent_UncompletesParentButNotExistingChildren()
    {
        var store = CreateStore();
        var parent = AddParent(store);
        var existing = AddChild(store, parent.Id, "Existing");
        store.SetCompleted(parent.Id, true);

        // Act
        var added = AddChild(store, parent.Id, "Added");

        // Assert
        Assert.False(added.IsCompleted);
        Assert.False(store.GetById(parent.Id)!.IsCompleted);
        Assert.Null(store.GetById(parent.Id)!.CompletedAt);
        Assert.True(store.GetById(existing.Id)!.IsCompleted);
    }

    [Fact]
    public void SetCompleted_Parent_CompletesAllChildren()
    {
        var store = CreateStore();
        var parent = AddParent(store);
        var first = AddChild(store, parent.Id, "First");
        var second = AddChild(store, parent.Id, "Second");

        // Act
        store.SetCompleted(parent.Id, true);

        // Assert
        Assert.True(store.GetById(parent.Id)!.IsCompleted);
        Assert.True(store.GetById(first.Id)!.IsCompleted);
        Assert.True(store.GetById(second.Id)!.IsCompleted);
        Assert.NotNull(store.GetById(first.Id)!.CompletedAt);
    }

    [Fact]
    public void SetCompleted_AllChildren_CompletesParent()
    {
        var store = CreateStore();
        var parent = AddParent(store);
        var first = AddChild(store, parent.Id, "First");
        var second = AddChild(store, parent.Id, "Second");

        // Act
        store.SetCompleted(first.Id, true);

        // Assert
        Assert.False(store.GetById(parent.Id)!.IsCompleted);

        // Act
        store.SetCompleted(second.Id, true);

        // Assert
        Assert.True(store.GetById(parent.Id)!.IsCompleted);
    }

    [Fact]
    public void SetCompleted_ChildUncompleted_UncompletesParent()
    {
        var store = CreateStore();
        var parent = AddParent(store);
        var first = AddChild(store, parent.Id, "First");
        var second = AddChild(store, parent.Id, "Second");
        store.SetCompleted(parent.Id, true);

        // Act
        store.SetCompleted(first.Id, false);

        // Assert
        Assert.False(store.GetById(first.Id)!.IsCompleted);
        Assert.Null(store.GetById(first.Id)!.CompletedAt);
        Assert.False(store.GetById(parent.Id)!.IsCompleted);
        Assert.True(store.GetById(second.Id)!.IsCompleted);
    }

    [Fact]
    public void SetCompleted_ParentUncompleted_UncompletesAllChildren()
    {
        var store = CreateStore();
        var parent = AddParent(store);
        var child = AddChild(store, parent.Id);
        store.SetCompleted(parent.Id, true);

        // Act
        store.SetCompleted(parent.Id, false);

        // Assert
        Assert.False(store.GetById(parent.Id)!.IsCompleted);
        Assert.False(store.GetById(child.Id)!.IsCompleted);
    }

    [Fact]
    public void SetCompleted_AlreadyInDesiredState_IsNoOp()
    {
        var store = CreateStore();
        var todo = AddParent(store);
        store.SetCompleted(todo.Id, true);
        var completedAt = store.GetById(todo.Id)!.CompletedAt;

        // Act
        store.SetCompleted(todo.Id, true);

        // Assert
        Assert.True(store.GetById(todo.Id)!.IsCompleted);
        Assert.Equal(completedAt, store.GetById(todo.Id)!.CompletedAt);
    }

    [Fact]
    public void SetCompleted_MissingTodo_ReturnsNull()
    {
        var store = CreateStore();

        // Act
        var todo = store.SetCompleted(Guid.NewGuid(), true);

        // Assert
        Assert.Null(todo);
    }

    [Fact]
    public void Delete_Parent_DeletesChildren()
    {
        var store = CreateStore();
        var parent = AddParent(store);
        var child = AddChild(store, parent.Id);

        // Act
        var deleted = store.Delete(parent.Id);

        // Assert
        Assert.True(deleted);
        Assert.Null(store.GetById(parent.Id));
        Assert.Null(store.GetById(child.Id));
        Assert.Empty(store.GetTopLevel());
    }

    [Fact]
    public void Delete_Child_LeavesParent()
    {
        var store = CreateStore();
        var parent = AddParent(store);
        var child = AddChild(store, parent.Id);

        // Act
        var deleted = store.Delete(child.Id);

        // Assert
        Assert.True(deleted);
        Assert.NotNull(store.GetById(parent.Id));
        Assert.Empty(store.GetChildren(parent.Id));
    }

    [Fact]
    public void Delete_MissingTodo_ReturnsFalse()
    {
        var store = CreateStore();

        // Act
        var deleted = store.Delete(Guid.NewGuid());

        // Assert
        Assert.False(deleted);
    }

    [Fact]
    public void Update_ChangesFieldsButNotCompletion()
    {
        var store = CreateStore();
        var todo = AddParent(store);
        store.SetCompleted(todo.Id, true);

        // Act
        var updated = store.Update(todo.Id, "Renamed", new DateOnly(2027, 1, 15), "Details");

        // Assert
        Assert.Equal("Renamed", updated!.Task);
        Assert.Equal(new DateOnly(2027, 1, 15), updated.Deadline);
        Assert.Equal("Details", updated.Details);
        Assert.True(updated.IsCompleted);
    }

    [Fact]
    public void Update_MissingTodo_ReturnsNull()
    {
        var store = CreateStore();

        // Act
        var updated = store.Update(Guid.NewGuid(), "Task", Deadline, null);

        // Assert
        Assert.Null(updated);
    }

    [Fact]
    public void GetTopLevel_OrdersByCreatedAtThenId()
    {
        var times = new Queue<DateTimeOffset>(new[]
        {
            new DateTimeOffset(2026, 12, 30, 10, 0, 0, TimeSpan.Zero),
            new DateTimeOffset(2026, 12, 30, 9, 0, 0, TimeSpan.Zero),
            new DateTimeOffset(2026, 12, 30, 9, 0, 0, TimeSpan.Zero),
        });
        var store = new TodoStore(() => times.Dequeue());
        var addedFirst = store.Add("Added first, created later", Deadline, null, null)!;
        var addedSecond = store.Add("Added second, created earlier", Deadline, null, null)!;
        var addedThird = store.Add("Added third, same time as second", Deadline, null, null)!;

        // Act
        var ordered = store.GetTopLevel();

        // Assert
        // The two 09:00 todos come first, in ascending Id order as the tiebreaker.
        Assert.Equal(new HashSet<Guid> { addedSecond.Id, addedThird.Id }, ordered.Take(2).Select(t => t.Id).ToHashSet());
        Assert.True(ordered[0].Id.CompareTo(ordered[1].Id) < 0);
        Assert.Equal(addedFirst.Id, ordered[2].Id);
    }

    [Fact]
    public void GetChildren_OrdersByCreatedAtThenId()
    {
        var times = new Queue<DateTimeOffset>(new[]
        {
            new DateTimeOffset(2026, 12, 30, 9, 0, 0, TimeSpan.Zero),
            new DateTimeOffset(2026, 12, 30, 10, 0, 0, TimeSpan.Zero),
            new DateTimeOffset(2026, 12, 30, 9, 0, 0, TimeSpan.Zero),
        });
        var store = new TodoStore(() => times.Dequeue());
        var parent = store.Add("Parent", Deadline, null, null)!;
        var addedFirst = store.Add("Added first, created later", Deadline, null, parent.Id)!;
        var addedSecond = store.Add("Added second, created earlier", Deadline, null, parent.Id)!;

        // Act
        var ordered = store.GetChildren(parent.Id);

        // Assert
        Assert.Equal(addedSecond.Id, ordered[0].Id);
        Assert.Equal(addedFirst.Id, ordered[1].Id);
    }

    [Fact]
    public void Seed_CreatesTwoTopLevelTodosWithThreeChildrenOnPlan()
    {
        var store = CreateStore();
        var today = new DateOnly(2026, 12, 30);

        // Act
        TodoSeedData.Seed(store, () => today);

        // Assert
        var topLevel = store.GetTopLevel();
        Assert.Equal(2, topLevel.Count);
        var plan = topLevel.Single(t => t.Task == "Plan the sample project");
        Assert.Equal(3, store.GetChildren(plan.Id).Count);
        Assert.Equal(today.AddDays(7), plan.Deadline);
        Assert.Equal(today.AddDays(-1), topLevel.Single(t => t.Task == "Review the foundational requirements").Deadline);
    }

    [Fact]
    public void GetById_ReturnsDetachedSnapshot()
    {
        var store = CreateStore();
        var todo = AddParent(store);

        // Act
        var snapshot = store.GetById(todo.Id)!;
        snapshot.Task = "Mutated";

        // Assert
        Assert.Equal("Parent", store.GetById(todo.Id)!.Task);
    }
}
