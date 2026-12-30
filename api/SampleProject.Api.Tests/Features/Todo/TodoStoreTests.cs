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

        var todo = AddParent(store);

        Assert.Null(todo.ParentId);
        Assert.False(todo.IsCompleted);
        Assert.Null(todo.CompletedAt);
        Assert.Single(store.GetTopLevel());
    }

    [Fact]
    public void Add_ChildToMissingParent_ReturnsNull()
    {
        var store = CreateStore();

        var child = store.Add("Child", Deadline, null, Guid.NewGuid());

        Assert.Null(child);
    }

    [Fact]
    public void Add_ChildToChild_ReturnsNull()
    {
        var store = CreateStore();
        var parent = AddParent(store);
        var child = AddChild(store, parent.Id);

        var grandchild = store.Add("Grandchild", Deadline, null, child.Id);

        Assert.Null(grandchild);
        Assert.Empty(store.GetChildren(child.Id));
    }

    [Fact]
    public void SetCompleted_Parent_CompletesAllChildren()
    {
        var store = CreateStore();
        var parent = AddParent(store);
        var first = AddChild(store, parent.Id, "First");
        var second = AddChild(store, parent.Id, "Second");

        store.SetCompleted(parent.Id, true);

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

        store.SetCompleted(first.Id, true);
        Assert.False(store.GetById(parent.Id)!.IsCompleted);

        store.SetCompleted(second.Id, true);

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

        store.SetCompleted(first.Id, false);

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

        store.SetCompleted(parent.Id, false);

        Assert.False(store.GetById(parent.Id)!.IsCompleted);
        Assert.False(store.GetById(child.Id)!.IsCompleted);
    }

    [Fact]
    public void SetCompleted_MissingTodo_ReturnsNull()
    {
        var store = CreateStore();

        Assert.Null(store.SetCompleted(Guid.NewGuid(), true));
    }

    [Fact]
    public void Delete_Parent_DeletesChildren()
    {
        var store = CreateStore();
        var parent = AddParent(store);
        var child = AddChild(store, parent.Id);

        Assert.True(store.Delete(parent.Id));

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

        Assert.True(store.Delete(child.Id));

        Assert.NotNull(store.GetById(parent.Id));
        Assert.Empty(store.GetChildren(parent.Id));
    }

    [Fact]
    public void Delete_MissingTodo_ReturnsFalse()
    {
        var store = CreateStore();

        Assert.False(store.Delete(Guid.NewGuid()));
    }

    [Fact]
    public void Update_ChangesFieldsButNotCompletion()
    {
        var store = CreateStore();
        var todo = AddParent(store);
        store.SetCompleted(todo.Id, true);

        var updated = store.Update(todo.Id, "Renamed", new DateOnly(2027, 1, 15), "Details");

        Assert.Equal("Renamed", updated!.Task);
        Assert.Equal(new DateOnly(2027, 1, 15), updated.Deadline);
        Assert.Equal("Details", updated.Details);
        Assert.True(updated.IsCompleted);
    }

    [Fact]
    public void Update_MissingTodo_ReturnsNull()
    {
        var store = CreateStore();

        Assert.Null(store.Update(Guid.NewGuid(), "Task", Deadline, null));
    }

    [Fact]
    public void GetById_ReturnsDetachedSnapshot()
    {
        var store = CreateStore();
        var todo = AddParent(store);

        var snapshot = store.GetById(todo.Id)!;
        snapshot.Task = "Mutated";

        Assert.Equal("Parent", store.GetById(todo.Id)!.Task);
    }
}
