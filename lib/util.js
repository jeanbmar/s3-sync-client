const path = require('path');

const util = {
    posixPathToLocalPath(filePath) {
        return filePath.split(path.posix.sep).join(path.sep);
    },
    localPathToPosixPath(filePath) {
        return filePath.split(path.sep).join(path.posix.sep);
    },
    // True when filePath is below directory. False for directory itself, for
    // paths above it and for paths on another drive.
    isInsideDirectory(filePath, directory) {
        const relativePath = path.relative(directory, filePath);
        return relativePath !== ''
            && relativePath !== '..'
            && !relativePath.startsWith(`..${path.sep}`)
            && !path.isAbsolute(relativePath);
    },
    parseBucketPrefix(bucketPrefix) {
        const [bucket, ...prefixTokens] = bucketPrefix.split('/');
        const prefix = prefixTokens.join('/');
        return { bucket, prefix };
    },
    diff(sourceObjects, targetObjects) {
        const sourceObjectMap = new Map(
            Array.from(sourceObjects.values())
                .map((sourceObject) => [sourceObject.id, sourceObject]),
        );
        const targetObjectMap = new Map(
            Array.from(targetObjects.values())
                .map((targetObject) => [targetObject.id, targetObject]),
        );
        const created = [];
        const updated = [];
        sourceObjectMap.forEach((sourceObject) => {
            const targetObject = targetObjectMap.get(sourceObject.id);
            if (targetObject === undefined) {
                created.push(sourceObject);
            } else if (
                sourceObject.size !== targetObject.size
                || sourceObject.lastModified > targetObject.lastModified
            ) {
                updated.push(sourceObject);
            }
        });
        const deleted = [];
        targetObjectMap.forEach((targetObject) => {
            if (!sourceObjectMap.has(targetObject.id)) {
                deleted.push(targetObject);
            }
        });
        return { created, updated, deleted };
    },
};

module.exports = util;
