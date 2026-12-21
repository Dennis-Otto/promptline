### Bug fixes

- **Ids such as `constructor`:** an object or a group whose id is also a name of every JavaScript object, such as `constructor`, `toString` or `__proto__`, can now be added, and a step that names one that isn't there is refused instead of acting on something that isn't part of the drawing. The DXF export keeps an object of the id `__proto__`, and a model to unfold is refused when a face names a point it doesn't have.
